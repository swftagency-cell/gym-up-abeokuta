<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Cookie;

class CurrentUser
{
    /**
     * Resolves ONLY an explicitly signed-in user from the `gymup_session` cookie
     * (returns null for guests so Guest mode works properly in the UI).
     */
    public static function resolveExplicit(Request $request): ?User
    {
        $cookieName = (string) config('gymup.session_cookie', 'gymup_session');
        $raw = $request->cookie($cookieName) ?? self::extractRawCookie($request, $cookieName);
        $payload = SessionToken::verify(is_string($raw) ? $raw : null);

        if (isset($payload['userId']) && is_string($payload['userId'])) {
            $member = User::with([
                'staffGym:id,name,slug,area',
                'creatorProfile:id,user_id,display_name',
            ])->find($payload['userId']);
            if (! $member || (int) ($payload['version'] ?? -1) !== (int) $member->session_version || ($payload['expires'] ?? 0) <= time()) {
                return null;
            }
            if (self::reserved($member->email) && ! app()->environment('testing')) {
                return null;
            }
            if ($request->hasHeader('X-Gym-Profile') && $request->header('X-Gym-Profile') !== 'user_'.$member->id) {
                return null;
            }

            // A signed cookie is accepted only while its own device entry is active.
            $sid = $payload['device'] ?? hash('sha256', $raw);
            if (!isset($payload['device'])) {
                // Previous releases had no device identifier. Keep a revocation
                // tombstone until the old cookie expires so it cannot re-enrol.
                self::track($member, $sid, $payload['expires'], $request);
            }
            $session = DB::table('sessions')->where('id', $sid)->where('user_id', $member->id)->first();
            if (!$session || $session->payload !== 'gymup:'.$payload['expires']) return null;
            if ($session->last_activity < time()-300) {
                DB::table('sessions')->where('id', $sid)->update(['last_activity'=>time()]);
            }
            $request->attributes->set('gymDevice', $sid);
            $request->attributes->set('gymUntil', $payload['expires']);
            $request->attributes->set('gymRemember', $payload['remember'] ?? false);
            return $member;
        }

        return null;
    }

    public static function resolve(Request $request): ?User
    {
        return self::resolveExplicit($request);
    }

    public static function reserved(string $email): bool
    {
        return ! config('gymup.show_demo_roster') && in_array(strtolower($email), config('gymup.demo_accounts'), true);
    }

    public static function makeCookie(User $user, bool $remember = false): Cookie
    {
        $expires = $remember ? now()->addDays((int) config('gymup.session_days', 14)) : now()->addHours(12);
        $sid = (string) Str::uuid();
        self::track($user, $sid, $expires->timestamp, request());
        $token = SessionToken::sign([
            'device' => $sid,
            'remember' => $remember,
            'userId' => $user->id,
            'version' => (int) $user->session_version,
            'expires' => $expires->timestamp,
            'role' => $user->role,
        ]);

        $isSecure = app()->environment('production') || (app()->bound('request') && request()->isSecure());

        return Cookie::create(
            name: (string) config('gymup.session_cookie', 'gymup_session'),
            value: $token,
            expire: $remember ? $expires->timestamp : 0,
            path: '/',
            secure: $isSecure,
            httpOnly: true,
            raw: false,
            sameSite: Cookie::SAMESITE_LAX,
        );
    }

    private static function track(User $user, string $sid, int $expires, Request $request): void
    {
        $agent = (string) $request->userAgent();
        $platform = match (true) {
            str_contains($agent, 'iPhone') => 'iPhone',
            str_contains($agent, 'iPad') => 'iPad',
            str_contains($agent, 'Android') => 'Android',
            str_contains($agent, 'Macintosh') => 'Mac',
            str_contains($agent, 'Windows') => 'Windows',
            default => 'Device',
        };
        $browser = match (true) {
            str_contains($agent, 'Edg') => 'Edge',
            str_contains($agent, 'Firefox') || str_contains($agent, 'FxiOS') => 'Firefox',
            str_contains($agent, 'Chrome') || str_contains($agent, 'CriOS') => 'Chrome',
            str_contains($agent, 'Safari') => 'Safari',
            default => 'Browser',
        };
        DB::table('sessions')->insertOrIgnore(['id'=>$sid,'user_id'=>$user->id,
            'user_agent'=>$browser.' · '.$platform, 'payload'=>'gymup:'.$expires, 'last_activity'=>time()]);
    }

    public static function revoke(User $user, string $sid): void
    {
        DB::table('sessions')->where('user_id',$user->id)->where('id',$sid)
            ->where('payload','like','gymup:%')->update(['payload'=>'revoked']);
        DB::table('reminder_devices')->where('user_id',$user->id)->where('device',$sid)->delete();
    }

    public static function forgetDevices(User $user): void
    {
        DB::table('sessions')->where('user_id',$user->id)->delete();
    }

    public static function expireCookie(): Cookie
    {
        $isSecure = app()->environment('production') || (app()->bound('request') && request()->isSecure());

        return Cookie::create(
            name: (string) config('gymup.session_cookie', 'gymup_session'),
            value: '',
            expire: time() - 3600,
            path: '/',
            secure: $isSecure,
            httpOnly: true,
            raw: false,
            sameSite: Cookie::SAMESITE_LAX,
        );
    }

    private static function extractRawCookie(Request $request, string $name): ?string
    {
        $header = (string) $request->header('Cookie', '');
        foreach (explode(';', $header) as $pair) {
            $parts = explode('=', trim($pair), 2);
            if (count($parts) === 2 && $parts[0] === $name) {
                return urldecode($parts[1]);
            }
        }

        return null;
    }
}
