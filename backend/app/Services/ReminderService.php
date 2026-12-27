<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Encryption\Encrypter;
use Illuminate\Support\Facades\DB;
use Minishlink\WebPush\Subscription;
use Minishlink\WebPush\VAPID;
use Minishlink\WebPush\WebPush;

class ReminderService
{
    private function cipher(): Encrypter
    {
        return new Encrypter(hash_hkdf('sha256', config('gymup.session_secret'), 32, 'gym-up-reminders-v1'), 'AES-256-CBC');
    }

    private function credentials(): array
    {
        $db = DB::table('reminder_identity');
        if (! $db->exists()) {
            $db->insertOrIgnore(['id' => 1, 'credentials' => $this->cipher()->encrypt(VAPID::createVapidKeys())]);
        }

        return $this->cipher()->decrypt($db->value('credentials'));
    }

    public function manage($request, $user)
    {
        $device = $request->attributes->get('gymDevice');
        abort_unless($device, 401);
        $mine = DB::table('reminder_devices')->where(['device' => $device, 'user_id' => $user->id]);
        $intent = $request->validate(['intent' => 'required|in:key,enable,disable,test'])['intent'];
        if ($intent === 'key') {
            return response()->json(['publicKey' => $this->credentials()['publicKey'], 'enabled' => $mine->exists()]);
        }
        if ($intent === 'test') {
            $row = $mine->where('expires', '>', time())->first();
            abort_unless($row, 422, 'Save device notifications first.');
            $sent = \Illuminate\Support\Facades\RateLimiter::attempt(
                'gymup:test-alert:'.$user->id, 2, function () use ($row) {
                    $client = $this->client(['VAPID' => ['subject' => 'https://gym-up-abeokuta.onrender.com'] + $this->credentials()]);
                    $sub = Subscription::create($this->cipher()->decrypt($row->subscription));

                    return $client->sendOneNotification($sub, json_encode(['kind' => 'test']), ['TTL' => 60]);
                }, 60);
            abort_if($sent === false, 429, 'Wait a minute before testing again.');
            abort_unless($sent->isSuccess(), 422, 'Save device notifications again and retry.');

            return response()->json(['ok' => true]);
        }
        if ($intent === 'disable') {
            $mine->delete();

            return response()->json(['ok' => true]);
        }
        $d = $request->validate([
            'subscription' => 'required|array:endpoint,expirationTime,keys',
            'subscription.endpoint' => 'required|string|max:2048',
            'subscription.keys' => 'required|array:p256dh,auth',
            'subscription.keys.p256dh' => 'required|string|regex:/^B[A-Za-z0-9_-]{86}$/D',
            'subscription.keys.auth' => 'required|string|regex:/^[A-Za-z0-9_-]{22}$/D',
            'settings' => 'required|array:training,meal,days,quiet,from,to,zone',
            'settings.zone' => 'required|timezone', 'settings.days' => 'present|array|max:7',
            'settings.days.*' => 'integer|between:0,6|distinct', 'settings.quiet' => 'required|boolean',
            'settings.from' => 'required|date_format:H:i', 'settings.to' => 'required|date_format:H:i',
            'settings.training' => 'nullable|date_format:H:i', 'settings.meal' => 'nullable|date_format:H:i',
        ]);
        $endpoint = $d['subscription']['endpoint'];
        abort_unless(preg_match('~^https://(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[A-Za-z0-9_./:?=&%+-]+$~D', $endpoint), 422, 'Unsupported push service.');
        $fingerprint = hash('sha256', $endpoint);
        $session = DB::table('sessions')->where('id', $device)->value('payload');
        DB::transaction(function () use ($device, $user, $fingerprint, $session, $d) {
            DB::table('reminder_devices')->where('device', $device)->orWhere('fingerprint', $fingerprint)->delete();
            DB::table('reminder_devices')->insert([
                'device' => $device, 'user_id' => $user->id, 'expires' => (int) substr($session, 6), 'fingerprint' => $fingerprint,
                'subscription' => $this->cipher()->encrypt($d['subscription']), 'settings' => json_encode($d['settings']),
                'last_tick' => time(),
            ]);
        });

        return response()->json(['ok' => true]);
    }

    public static function due(array $s, CarbonImmutable $now, int $previous): array
    {
        $local = $now->setTimezone($s['zone']);
        $inQuiet = static function ($time) use ($s) {
            if (! $s['quiet']) {
                return false;
            }
            $a = $s['from'];
            $b = $s['to'];

            return $a <= $b ? $time >= $a && $time < $b : $time >= $a || $time < $b;
        };
        if ($inQuiet($local->format('H:i'))) {
            return [];
        }
        $due = [];
        foreach (['training', 'meal'] as $kind) {
            if (empty($s[$kind]) || $inQuiet($s[$kind])) {
                continue;
            }
            if ($kind === 'training' && ! in_array($local->dayOfWeek, $s['days'])) {
                continue;
            }
            $stamp = $local->setTimeFromTimeString($s[$kind])->timestamp;
            if ($stamp > $previous && $stamp <= $now->timestamp && $stamp > $now->timestamp - 300) {
                $due[] = $kind;
            }
        }

        return $due;
    }

    protected function client(array $auth): WebPush
    {
        return new WebPush($auth, ['TTL' => 240], 8, ['allow_redirects' => false]);
    }

    public function tick(): void
    {
        $now = CarbonImmutable::now();
        DB::table('reminder_devices')->where('expires', '<=', $now->timestamp)->delete();
        $push = null;
        foreach (DB::table('reminder_devices')->orderBy('device')->lazy(100) as $row) {
            try {
                $s = json_decode($row->settings, true);
                $due = self::due($s, $now, $row->last_tick);
                if (! $due) {
                    continue;
                }
                if (! DB::table('sessions')->where(['id' => $row->device, 'user_id' => $row->user_id, 'payload' => 'gymup:'.$row->expires])->exists()) {
                    continue;
                }
                $mine = DB::table('reminder_devices')->where('device', $row->device)->where('fingerprint', $row->fingerprint);
                if (! (clone $mine)->where('last_tick', $row->last_tick)->update(['last_tick' => $now->timestamp])) {
                    continue;
                }
                $start = $now->setTimezone($s['zone'])->startOfDay()->utc();
                foreach ($due as $kind) {
                    $work = $kind === 'training';
                    if (DB::table($work ? 'workout_sessions' : 'meal_logs')->where('user_id', $row->user_id)
                        ->whereNull('deleted_at')->whereBetween($work ? 'performed_at' : 'logged_at', [$start, $now])->exists()) {
                        continue;
                    }
                    $push ??= $this->client(['VAPID' => ['subject' => 'https://gym-up-abeokuta.onrender.com'] + $this->credentials()]);
                    $sub = Subscription::create($this->cipher()->decrypt($row->subscription));
                    $report = $push->sendOneNotification($sub, json_encode(['kind' => $kind]));
                    if ($report->isSubscriptionExpired()) {
                        $mine->delete();
                        break;
                    }
                    if (! $report->isSuccess()) {
                        logger()->warning('Reminder delivery unavailable');
                    }
                }
            } catch (\Throwable) {
                logger()->warning('Unable to process a reminder');
            }
        }
    }
}
