<?php

namespace App\Http\Controllers\Api;

use App\Models\HubLink;
use App\Models\HubMember;
use App\Models\WorkoutSession;
use App\Support\CurrentUser;
use App\Support\Lagos;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

trait CreatorCircles
{
    private function creatorData($user, $me, $excluded)
    {
        if (! $user) {
            return [];
        }
        $pages = DB::table('creator_pages')->whereNotIn('owner', $excluded)->get();
        $since = now(Lagos::TZ)->subDays(6)->startOfDay();
        $data = ['pages' => $pages->map(fn ($p) => [
            'owner' => $p->owner, 'cover' => $p->cover, 'credentials' => $p->credentials, 'social' => $p->social,
            'featured' => $p->featured, 'verified' => $p->status === 'approved',
        ])];
        $data['clips'] = DB::table('creator_clips')->whereIn('owner', $pages->filter(fn ($p) => $p->status === 'approved' || $p->owner === $me)->pluck('owner'))->get(['id', 'owner', 'exercise']);
        if ($user->role === 'OPERATOR') {
            $data['review'] = $pages->whereIn('status', ['pending', 'approved'])->values();
        }
        if (! $me) {
            return $data;
        }
        $events = DB::table('creator_events')->where('owner', $me)->where('day', '>=', $since->toDateString());

        return $data + [
            'status' => $pages->firstWhere('owner', $me)?->status ?? 'none',
            'visits' => (clone $events)->where('subject', 'profile')->selectRaw('day,count(*) as total')->groupBy('day')->pluck('total', 'day'),
            'starts' => (clone $events)->where('subject', '!=', 'profile')->selectRaw('subject,count(*) as total')->groupBy('subject')->pluck('total', 'subject'),
            'newFollowers' => HubLink::where(['kind' => 'follow', 'target' => $me])->where('created_at', '>=', $since->utc())->count(),
        ];
    }

    private function coachClip($request, $me, $action)
    {
        $name = $request->validate(['exercise' => ['required', Rule::in(self::MOVEMENTS)]])['exercise'];

        return DB::transaction(function () use ($request, $me, $action, $name) {
            $status = DB::table('creator_pages')->where('owner', $me)->lockForUpdate()->value('status');
            $all = DB::table('creator_clips')->where('owner', $me);
            $item = (clone $all)->where('exercise', $name);
            if ($action === 'removeClip') {
                $item->delete();

                return response()->json(['ok' => true]);
            }
            abort_unless($status === 'approved', 403);
            abort_if(! $item->exists() && $all->count() >= 5, 422, 'Remove a clip before uploading another.');
            $data = $request->validate(['clip' => 'required|string|max:2800000'])['clip'];
            $bytes = base64_decode($data, true);
            abort_unless($bytes && strlen($bytes) <= 2097152 && substr($bytes, 4, 4) === 'ftyp'
                && (new \finfo(FILEINFO_MIME_TYPE))->buffer($bytes) === 'video/mp4', 422, 'Choose an MP4 up to 2 MB.');
            DB::table('creator_clips')->updateOrInsert(['owner' => $me, 'exercise' => $name], ['id' => strtolower((string) Str::ulid()), 'video' => $data]);

            return response()->json(['ok' => true]);
        });
    }

    public function showClip(Request $request, string $id)
    {
        $user = CurrentUser::resolveExplicit($request);
        abort_unless($user, 401);
        $me = HubMember::where('user_id', $user->id)->value('id');
        $data = DB::table('creator_clips as c')->join('creator_pages as p', 'p.owner', '=', 'c.owner')
            ->where('c.id', $id)->where('p.status', 'approved')->whereNotIn('c.owner', $this->excludedMembers($me))->value('video');
        abort_unless($data, 404);
        $bytes = base64_decode($data);
        $headers = ['Cache-Control' => 'private, no-store', 'Content-Type' => 'video/mp4', 'Accept-Ranges' => 'bytes', 'X-Content-Type-Options' => 'nosniff', 'Content-Security-Policy' => "default-src 'none'; media-src 'self'; sandbox"];
        $size = strlen($bytes);
        if (preg_match('/^bytes=(\d{1,10})-(\d{0,10})$/', $request->header('Range', ''), $parts)) {
            $start = (int) $parts[1];
            $end = $parts[2] === '' ? $size - 1 : min((int) $parts[2], $size - 1);
            if ($start > $end) {
                return response('', 416, $headers + ['Content-Range' => "bytes */$size"]);
            }

            return response(substr($bytes, $start, $end - $start + 1), 206, $headers + ['Content-Range' => "bytes $start-$end/$size"]);
        }

        return response($bytes, 200, $headers);
    }

    private function circleGyms($user)
    {
        return DB::table('branch_members')->where(['user_id' => $user->id, 'joined' => 1])->pluck('gym_id')->merge($this->managedBranches($user));
    }

    private function circleData($user, $me, $excluded)
    {
        if (! $me) {
            return [];
        }
        $today = now(Lagos::TZ)->startOfDay();
        $date = $today->toDateString();
        $mine = DB::table('circle_entries')->where('member', $me)->select('circle_id');
        $visible = DB::table('training_circles')->whereNotIn('owner', $excluded)
            ->where(fn ($q) => $q->whereNull('partner')->orWhere('partner', $me)->orWhere('owner', $me))
            ->where(fn ($q) => $q->whereNull('partner')->orWhereNotIn('partner', $excluded))
            ->where(fn ($q) => $q->whereNull('gym_id')->orWhereIn('gym_id', $this->circleGyms($user)));
        $rows = (clone $visible)->whereIn('id', $mine)->latest('id')->get()
            ->concat($visible->whereNotIn('id', $mine)->where('ends', '>=', $date)->orderByRaw('case when partner is null then 1 else 0 end')->latest('id')->limit(60)->get());
        if ($rows->isEmpty()) {
            return [];
        }
        $entries = DB::table('circle_entries as e')->join('hub_members as h', 'h.id', '=', 'e.member')
            ->whereIn('circle_id', $rows->pluck('id'))->whereNotIn('member', $excluded)
            ->get(['e.*', 'h.user_id']);
        // Only the member's own days and explicitly shared scores are needed.
        $players = $entries->filter(fn ($e) => $e->member === $me || $e->ranked);
        $days = WorkoutSession::whereIn('user_id', $players->pluck('user_id')->unique())
            ->where('performed_at', '>=', CarbonImmutable::parse($rows->min('starts'), Lagos::TZ)->utc())
            ->where('performed_at', '<', $today->copy()->addDay()->utc())
            ->get(['user_id', 'performed_at'])->groupBy('user_id')
            ->map(fn ($logs) => $logs->map(fn ($s) => $s->performed_at->timezone(Lagos::TZ)->toDateString())->unique());
        $groups = $entries->groupBy('circle_id');

        return $rows->map(function ($r) use ($groups, $me, $days) {
            $group = $groups->get($r->id, collect());
            $r->count = $group->count();
            $r->mine = null;
            $board = [];
            foreach ($group as $e) {
                if (! $e->ranked && $e->member !== $me) {
                    continue;
                }
                $count = $days->get($e->user_id, collect())->filter(fn ($d) => $d >= $e->joined && $d <= $r->ends)->count();
                $score = min($r->goal, $count);
                if ($e->member === $me) {
                    $r->mine = ['score' => $score, 'ranked' => (bool) $e->ranked];
                }
                if ($e->ranked) {
                    $board[] = ['id' => $e->member, 'score' => $score];
                }
            }
            $r->board = $r->mine ? collect($board)->sortByDesc('score')->take(30)->values() : [];

            return $r;
        })->values();
    }

    private function circleAction($request, $user, $me)
    {
        $v = $request->validate([
            'intent' => 'required|in:clip,removeClip,visit,start,page,approve,reject,create,join,rank,leave,close,decline',
            'id' => 'required_unless:intent,page,create,clip,removeClip|string|max:40',
        ]);
        $action = $v['intent'];
        $id = $v['id'] ?? null;
        $date = now(Lagos::TZ)->toDateString();
        $excluded = $this->excludedMembers($me);
        $plans = DB::table('training_programmes')->whereNotNull('published')->whereNotIn('owner', $excluded);
        if (in_array($action, ['visit', 'start'])) {
            $owner = $action === 'visit' ? HubMember::whereKey($id)->value('id') : $plans->where('id', $id)->value('owner');
            if ($owner && $owner !== $me && ! $excluded->contains($owner)) {
                DB::table('creator_events')->where('visitor', $user->id)->where('day', '<', now(Lagos::TZ)->subDays(6)->toDateString())->delete();
                DB::table('creator_events')->insertOrIgnore(['owner' => $owner, 'visitor' => $user->id, 'subject' => $action === 'visit' ? 'profile' : $id, 'day' => $date]);
            }

            return response()->json(['ok' => true]);
        }
        if (in_array($action, ['approve', 'reject'])) {
            abort_unless($user->role === 'OPERATOR', 403);
            $review = $request->validate(['credentials' => 'required|string|max:180']);
            $q = DB::table('creator_pages')->where('owner', $id)->where('credentials', $review['credentials'])
                ->whereIn('status', $action === 'approve' ? ['pending'] : ['pending', 'approved']);
            abort_unless($q->update(['status' => $action === 'approve' ? 'approved' : 'declined']), 409);

            return response()->json(['ok' => true]);
        }
        abort_unless($me, 403);
        if (in_array($action, ['clip', 'removeClip'])) {
            return $this->coachClip($request, $me, $action);
        }
        if ($action === 'page') {
            $p = $request->validate(['credentials' => 'nullable|string|max:180', 'social' => 'nullable|regex:/^[a-zA-Z0-9_.]{1,30}$/',
                'featured' => 'nullable|ulid', 'image' => 'nullable|string|max:180000', 'apply' => 'boolean', 'removeCover' => 'boolean']);
            $old = DB::table('creator_pages')->where('owner', $me)->first();
            $credentials = $p['credentials'] ?? null;
            $status = $old?->credentials === $credentials ? ($old?->status ?? 'none') : 'none';
            if ($p['apply'] ?? false) {
                abort_unless($credentials, 422, 'Add qualifications before requesting review.');
                if ($status !== 'approved') {
                    $status = 'pending';
                }
            }
            if ($p['featured'] ?? null) {
                abort_unless($plans->where(['owner' => $me, 'id' => $p['featured']])->exists(), 422);
            }
            $cover = ($p['removeCover'] ?? false) ? null : $old?->cover;
            if ($img = $p['image'] ?? null) {
                $cover = $this->programmeCover($user, $img);
            }
            DB::table('creator_pages')->updateOrInsert(['owner' => $me], compact('credentials', 'status', 'cover') + [
                'featured' => $p['featured'] ?? null, 'social' => $p['social'] ?? null]);

            return response()->json(['ok' => true]);
        }

        return DB::transaction(function () use ($user, $action, $request, $me, $date, $excluded, $plans, $id) {
            $table = DB::table('training_circles');
            if ($action === 'create') {
                abort_if(DB::table('user_app_states')->where('user_id', $user->id)->where('state_json->profileHidden', true)->exists(), 403, 'A public profile is required to host.');
                $p = $request->validate(['title' => 'required|string|max:55', 'duration' => 'required|integer|in:7,14,30',
                    'goal' => 'required|integer|min:1|lte:duration', 'partner' => 'nullable|string|max:40',
                    'gym' => 'nullable|ulid', 'programme' => 'nullable|ulid']);
                HubMember::whereKey($me)->lockForUpdate()->firstOrFail();
                abort_if((clone $table)->where('owner', $me)->where('ends', '>=', $date)->count() >= 5, 422, 'Finish an active challenge first.');
                if ($p['partner'] ?? null) {
                    abort_if(($p['gym'] ?? null) || $me === $p['partner'] || $excluded->contains($p['partner']), 422);
                    abort_unless(HubLink::where(['owner' => $p['partner'], 'target' => $me, 'kind' => 'follow'])->exists(), 403);
                }
                if ($p['gym'] ?? null) {
                    abort_unless($this->managedBranches($user)->contains($p['gym']), 403);
                }
                if ($p['programme'] ?? null) {
                    abort_unless($plans->where(['owner' => $me, 'id' => $p['programme']])->exists(), 422);
                }
                $id = strtolower((string) Str::ulid());
                $table->insert(['id' => $id, 'title' => $p['title'], 'goal' => $p['goal'], 'owner' => $me, 'starts' => $date,
                    'ends' => now(Lagos::TZ)->addDays($p['duration'] - 1)->toDateString(), 'partner' => $p['partner'] ?? null,
                    'gym_id' => $p['gym'] ?? null, 'programme' => $p['programme'] ?? null]);
            } else {
                $r = $table->where('id', $id)->lockForUpdate()->first();
                abort_if(! $r, 404);
                $entry = DB::table('circle_entries')->where(['circle_id' => $id, 'member' => $me]);
                if ($action === 'close' || $action === 'decline') {
                    abort_unless($action === 'close' ? ($r->owner === $me || ($user->role === 'OPERATOR' && ! $r->partner)) : ($r->partner === $me && ! $entry->exists()), 403);
                    $table->delete();

                    return response()->json(['ok' => true]);
                }
                if ($action === 'leave') {
                    abort_if($r->owner === $me, 409);
                    if ($r->partner === $me) {
                        $table->delete();
                    } else {
                        $entry->delete();
                    }

                    return response()->json(['ok' => true]);
                }
                abort_if($excluded->contains($r->owner) || ($r->partner && $r->partner !== $me && $r->owner !== $me), 404);
                if ($r->gym_id) {
                    abort_unless($this->circleGyms($user)->contains($r->gym_id), 403);
                }
                if ($action === 'rank') {
                    $rank = $request->validate(['ranked' => 'required|boolean']);
                    abort_unless($entry->exists(),403);
                    $entry->update(['ranked' => (int) $rank['ranked']]);

                    return response()->json(['ok' => true]);
                }
                abort_if($r->ends < $date,409,'Challenge finished.');
            }
            DB::table('circle_entries')->insertOrIgnore(['circle_id' => $id, 'member' => $me, 'joined' => $date]);

            return response()->json(['id' => $id]);
        });
    }
}
