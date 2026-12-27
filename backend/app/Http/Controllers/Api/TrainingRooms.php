<?php

namespace App\Http\Controllers\Api;

use App\Models\HubLink;
use App\Models\HubMember;
use App\Models\ModerationReport;
use App\Models\UserAppState;
use App\Models\WorkoutSession;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

trait TrainingRooms
{
    private function partnerHidden($user): bool
    {
        return UserAppState::where('user_id', $user->id)->where('state_json->profileHidden', true)->exists();
    }

    private function privateRooms($user, $me, $excluded): array
    {
        if (! $me || $this->partnerHidden($user)) {
            return [];
        }
        $excluded = $excluded->merge(HubLink::where(['owner' => $me, 'kind' => 'mute'])->pluck('target'));
        $rooms = DB::table('training_rooms as r')->join('room_members as m', 'r.id', '=', 'm.room')
            ->where('m.member', $me)->whereNotIn('r.owner', $excluded)->orderByDesc('r.id')
            ->get(['r.id', 'r.title', 'r.owner', 'r.goal', 'r.pair_key', 'r.meeting', 'm.joined', 'm.ranked', 'm.attending']);
        $active = $rooms->whereNotNull('joined')->pluck('id');
        $members = DB::table('room_members as m')->join('hub_members as h', 'h.id', '=', 'm.member')
            ->whereIn('room', $active)->whereNotIn('member', $excluded)->get(['m.*', 'h.user_id']);
        $today = now('Africa/Lagos');
        $start = $today->copy()->startOfWeek(1);
        $days = WorkoutSession::whereIn('user_id', $members->filter(fn ($m) => $m->ranked || $m->member === $me)->pluck('user_id'))
            ->where('performed_at', '>=', $start->utc())->where('performed_at', '<', $today->copy()->addDay()->utc())
            ->get(['user_id', 'performed_at'])->groupBy('user_id')->map(fn ($logs) => $logs->map(fn ($w) => $w->performed_at->timezone('Africa/Lagos')->toDateString())->unique());
        $latest = DB::table('room_notes as n')->join('room_members as m', 'm.room', '=', 'n.room')
            ->where('m.member', $me)->whereIn('n.room', $active)->whereColumn('n.created', '>=', 'm.joined')
            ->whereNotIn('n.sender', $excluded)->where('n.sender', '!=', $me)->where('hidden', 0)
            ->selectRaw('n.room,max(n.id) as last_id')->groupBy('n.room')->pluck('last_id', 'room');
        $out = [];
        foreach ($rooms as $r) {
            $group = $members->where('room', $r->id);
            if ($r->pair_key && $r->joined && $group->count() !== 2) {
                continue;
            }
            $r->pair = (bool) $r->pair_key;
            unset($r->pair_key);
            $r->people = [];
            $r->invited = [];
            if (! $r->joined) {
                $r->meeting = null;
            }
            foreach ($group as $m) {
                if (! $m->joined) {
                    if ($me === $r->owner) {
                        $r->invited[] = $m->member;
                    }

                    continue;
                }
                $since = date_create('@'.intdiv($m->joined, 1000))->setTimezone(new \DateTimeZone('Africa/Lagos'))->format('Y-m-d');
                $score = ($m->ranked || $m->member === $me) ? $days->get($m->user_id, collect())->filter(fn ($d) => $d >= $since)->count() : null;
                $r->people[] = ['id' => $m->member, 'attending' => (bool) $m->attending, 'score' => $score, 'ranked' => (bool) $m->ranked];
            }
            $r->latest = $latest[$r->id] ?? null;
            $out[] = $r;
        }
        $mine = DB::table('branch_members')->where(['user_id' => $user->id, 'joined' => 1])->select('gym_id');
        $near = DB::table('branch_buddies as b')->join('hub_members as h', 'h.id', '=', 'b.member')
            ->join('branch_members as m', fn ($j) => $j->on('m.user_id', '=', 'h.user_id')->on('m.gym_id', '=', 'b.gym_id'))
            ->where('m.joined', 1)->whereIn('b.gym_id', $mine)->whereNotIn('b.member', $excluded)->get(['b.gym_id', 'b.member']);

        return ['rooms' => $out, 'near' => $near];
    }

    private function roomAction($request, $user, $me)
    {
        abort_unless($me, 403);
        $intent = $request->validate(['intent' => 'required|in:create,invite,accept,leave,send,read,report,rank,meet,attend,near,remove'])['intent'];
        if ($intent !== 'leave') {
            abort_if($this->partnerHidden($user), 403, 'Enable your community profile first.');
        }
        $id = $request->validate(['id' => 'sometimes|ulid'])['id'] ?? null;
        $stamp = now()->getTimestampMs();
        if ($intent === 'near') {
            abort_unless(DB::table('branch_members')->where(['user_id' => $user->id, 'gym_id' => $id, 'joined' => 1])->exists(), 403);
            $key = ['member' => $me, 'gym_id' => $id];
            if ($request->boolean('on')) {
                DB::table('branch_buddies')->insertOrIgnore($key);
            } else {
                DB::table('branch_buddies')->where($key)->delete();
            }

            return response()->json(['ok' => true]);
        }
        if (in_array($intent, ['create', 'invite', 'send', 'report'])) {
            $k = 'room:'.$intent.':'.$me;
            abort_unless(RateLimiter::attempt($k, $intent === 'send' ? 30 : 10, fn () => true, 60), 429);
        }

        return DB::transaction(function () use ($request, $user, $me, $intent, $id, $stamp) {
            $rooms = DB::table('training_rooms');
            $members = DB::table('room_members');
            if ($intent === 'create' || $intent === 'invite') {
                $targets = $request->validate(['targets' => 'required|array|min:1|max:11', 'targets.*' => 'required|string|max:40|distinct'])['targets'];
                foreach ($targets as $target) {
                    $this->assertVisibleMember($target, $me);
                    abort_unless($target !== $me && HubLink::where(['owner' => $target, 'target' => $me, 'kind' => 'follow'])->exists(), 403, 'Invite a follower.');
                }
            }
            if ($intent === 'create') {
                $d = $request->validate(['title' => 'required|string|max:55', 'goal' => 'required|integer|between:1,7']);
                $pair = null;
                if ($request->boolean('pair')) {
                    abort_unless(count($targets) === 1, 422);
                    $ids = [$me, $targets[0]];
                    sort($ids, SORT_STRING);
                    $pair = implode(':', $ids);
                    $d['title'] = 'Training partners';
                }
                HubMember::where('id', $me)->lockForUpdate()->firstOrFail();
                abort_if($rooms->where('owner', $me)->count() >= 20, 422, 'Close an old group first.');
                $id = (string) Str::ulid();
                abort_unless(DB::table('training_rooms')->insertOrIgnore($d + ['id' => $id, 'owner' => $me, 'created' => $stamp, 'pair_key' => $pair]), 409, 'A partner invitation already exists.');
                $members->insert(['room' => $id, 'member' => $me, 'joined' => $stamp]);
                foreach ($targets as $target) {
                    $members->insert(['room' => $id, 'member' => $target]);
                }

                return response()->json(['id' => $id]);
            }
            $r = $rooms->where('id', $id)->lockForUpdate()->first();
            $mine = $members->where(['room' => $id, 'member' => $me]);
            $m = (clone $mine)->first();
            abort_unless($m && $r, 404);
            $group = DB::table('room_members')->where('room', $id);
            if ($intent === 'leave') {
                if ($r->owner === $me || $r->pair_key) {
                    $rooms->delete();
                } else {
                    $mine->delete();
                }

                return response()->json(['ok' => true]);
            }
            $this->assertVisibleMember($r->owner, $me);
            if ($r->pair_key) {
                $this->assertVisibleMember((clone $group)->where('member', '!=', $me)->value('member'), $me);
            }
            if ($intent === 'accept') {
                abort_if($m->joined, 409);
                $mine->update(['joined' => $stamp]);

                return response()->json(['id' => $id]);
            }
            abort_unless($m->joined, 403);
            $host = $me === $r->owner;
            if (in_array($intent, ['meet', 'invite', 'remove'])) {
                abort_unless($host, 403);
            }
            $excluded = $this->excludedMembers($me)->merge(HubLink::where(['owner' => $me, 'kind' => 'mute'])->pluck('target'));
            $notes = DB::table('room_notes')->where('room', $id)->where('created', '>=', $m->joined)->where('hidden', 0)->whereNotIn('sender', $excluded);
            switch ($intent) {
                case 'read':
                    $before = $request->validate(['before' => 'nullable|ulid'])['before'] ?? null;
                    $rows = $notes->when($before, fn ($q) => $q->where('id', '<', $before))->latest('id')->limit(41)->get(['id', 'sender', 'body', 'created']);

                    return response()->json(['messages' => $rows->take(40)->reverse()->values(), 'more' => $rows->count() > 40], 200, ['Cache-Control' => 'private, no-store']);
                case 'send':
                    abort_if((clone $group)->whereNotNull('joined')->count() < 2, 409, 'Wait for someone to join.');
                    $body = $request->validate(['body' => 'required|string|max:600'])['body'];
                    DB::table('room_notes')->insert(['room' => $id, 'id' => (string) Str::ulid(), 'sender' => $me, 'created' => $stamp, 'body' => $body]);
                    break;
                case 'report':
                    $note = $notes->where('id', $request->validate(['note' => 'required|ulid'])['note'])->first();
                    abort_unless($note && $note->sender !== $me, 404);
                    ModerationReport::firstOrCreate(['reporter_id' => $user->id, 'target_id' => $note->id, 'target_type' => 'ROOM', 'status' => 'OPEN'],
                        ['reason' => $request->validate(['reason' => 'required|string|max:160'])['reason'], 'severity' => 'ROUTINE']);
                    break;
                case 'rank': $mine->update(['ranked' => (int) $request->boolean('on')]);
                    break;
                case 'attend':
                    abort_unless($r->meeting, 409);
                    $mine->update(['attending' => (int) $request->boolean('on')]);
                    break;
                case 'meet':
                    $date = $request->validate(['meeting' => 'nullable|date_format:Y-m-d\TH:i'])['meeting'] ?? null;
                    abort_if($date && $date <= now('Africa/Lagos')->format('Y-m-d\TH:i'), 422, 'Choose a future time in Lagos.');
                    $rooms->update(['meeting' => $date]);
                    $group->update(['attending' => 0]);
                    break;
                case 'invite':
                    abort_if($r->pair_key || $group->count() + count($targets) > 12, 422, 'Groups have up to 12 members.');
                    foreach ($targets as $target) {
                        $group->insertOrIgnore(['room' => $id, 'member' => $target]);
                    }
                    break;
                case 'remove':
                    $target = $request->validate(['member' => 'required|string|max:40'])['member'];
                    abort_if($r->pair_key || $target === $me,403);
                    $group->where('member',$target)->delete();
                    break;
            }

            return response()->json(['id' => $id]);
        });
    }
}
