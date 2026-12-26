<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CrewMembership;
use App\Models\CrewPost;
use App\Models\Milestone;
use App\Models\WorkoutSession;
use App\Models\XpEntry;
use App\Support\Camel;
use App\Support\CurrentUser;
use App\Support\Lagos;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class WorkoutController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = CurrentUser::resolve($request);
        if (! $user) {
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        $week = Lagos::weekBounds();

        $workouts = WorkoutSession::where('user_id', $user->id)
            ->orderByDesc('performed_at')
            ->limit(60)
            ->get();

        $xpEntries = XpEntry::where('user_id', $user->id)
            ->orderByDesc('created_at')
            ->limit(30)
            ->get();

        $milestones = Milestone::where('user_id', $user->id)
            ->orderByDesc('achieved_at')
            ->get();

        $weeklyCount = WorkoutSession::where('user_id', $user->id)
            ->whereBetween('performed_at', [$week['start'], $week['end']])
            ->count();

        $totalXp = (int) XpEntry::where('user_id', $user->id)->sum('amount');

        return response()->json(Camel::keys([
            'workouts' => $workouts->toArray(),
            'weekly_count' => $weeklyCount,
            'weekly_goal' => $user->weekly_session_goal,
            'total_xp' => $totalXp,
            'xp_entries' => $xpEntries->toArray(),
            'milestones' => $milestones->toArray(),
        ]));
    }

    public function store(Request $request): JsonResponse
    {
        $user = CurrentUser::resolve($request);
        if (! $user) {
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        $validated = $request->validate([
            'title' => ['required', 'string', 'min:1', 'max:100'],
            'category' => ['nullable', Rule::in(['Strength', 'Cardio', 'Mobility', 'Group Class', 'Recovery'])],
            'day' => ['nullable', 'date_format:Y-m-d', 'before_or_equal:'.now(Lagos::TZ)->toDateString()],
            'programmeId' => 'nullable|ulid',
            'programmeDay' => 'required_with:programmeId|integer|between:0,47',
            'setLog' => ['sometimes', 'array', 'list', 'max:160'],
            'setLog.*' => ['array:exercise,kg,reps,seconds,effort'],
            'setLog.*.effort'=>['sometimes','in:Easy,Steady,Hard'],
            'setLog.*.exercise' => ['required', 'string', 'max:80'],
            'setLog.*.kg' => ['sometimes', 'numeric', 'between:0,2000', 'missing_with:setLog.*.seconds'],
            'setLog.*.reps' => ['required_without:setLog.*.seconds', 'missing_with:setLog.*.seconds', 'integer', 'between:1,9999'],
            'setLog.*.seconds' => ['required_without:setLog.*.reps', 'integer', 'between:1,86400'],
            'durationMin' => ['required', 'integer', 'min:1', 'max:1440'],
            'note' => ['nullable', 'string', 'max:500'],
            'visibility' => ['nullable', Rule::in(['PRIVATE', 'CREW', 'PUBLIC'])],
            'clientIdempotencyKey' => ['nullable', 'string', 'max:120'],
            'shareToCrewId' => ['nullable', 'string'],
        ]);

        // Offline retry idempotency check (Blueprint M02 & Section 14)
        if (! empty($validated['clientIdempotencyKey'])) {
            $existing = WorkoutSession::withTrashed()
                ->where('client_idempotency_key', $validated['clientIdempotencyKey'])
                ->first();
            if ($existing && $existing->user_id === $user->id) {
                return response()->json(Camel::keys([
                    'workout' => $existing->toArray(),
                    'deduplicated' => true,
                    'xp_awarded' => 0,
                ]));
            }
        }

        $performed = ! empty($validated['day'])
            ? CarbonImmutable::parse($validated['day'].' 12:00:00', Lagos::TZ)->utc()
            : now();
        $week = Lagos::weekBounds($performed);

        $result = DB::transaction(function () use ($user, $validated, $week, $performed) {
            $visibility = $validated['visibility'] ?? 'PRIVATE';

            $workout = WorkoutSession::create([
                'user_id' => $user->id,
                'title' => trim($validated['title']),
                'category' => $validated['category'] ?? 'Strength',
                'set_log' => $validated['setLog'] ?? null,
                'duration_min' => (int) $validated['durationMin'],
                'note' => isset($validated['note']) && trim($validated['note']) !== '' ? trim($validated['note']) : null,
                'performed_at' => $performed,
                'visibility' => $visibility,
                'source' => 'SELF_REPORTED',
                'client_idempotency_key' => $validated['clientIdempotencyKey'] ?? null,
            ]);

            // A retry or a second device can never advance the same day twice.
            if (!empty($validated['programmeId']) && !empty($validated['setLog'])) {
                $join = DB::table('programme_members')->where('user_id', $user->id)
                    ->where('programme_id', $validated['programmeId'])->whereNotNull('snapshot')
                    ->where('completed', $validated['programmeDay'])->whereIn('status', ['active','paused']);
                $row = (clone $join)->lockForUpdate()->first();
                if ($row) {
                    $next = $row->completed + 1;
                    $recovery=(int)(json_decode($row->snapshot)->days[$next-1]->recovery??0);
                    $join->update(['completed'=>$next,'next_date'=>$recovery && $next<count(json_decode($row->snapshot)->days)?$performed->copy()->timezone(Lagos::TZ)->addDays(1+$recovery)->toDateString():null,
                        'status'=>$next >= count(json_decode($row->snapshot)->days) ? 'finished' : $row->status]);
                }
            }

            $weeklyCount = WorkoutSession::where('user_id', $user->id)
                ->whereBetween('performed_at', [$week['start'], $week['end']])
                ->count();

            $xpAwarded = 0;

            // Blueprint p.14: +50 XP per completed planned session, capped at weekly plan
            if ($weeklyCount <= $user->weekly_session_goal) {
                XpEntry::create([
                    'user_id' => $user->id,
                    'amount' => 50,
                    'rule_version' => 'v1',
                    'source_event_type' => 'WORKOUT_LOGGED',
                    'source_event_id' => $workout->id,
                    'note' => 'Logged session: '.$workout->title,
                ]);
                $xpAwarded += 50;
            }

            // Blueprint p.14: +100 XP when hitting weekly goal (once per Lagos week)
            if ($weeklyCount === $user->weekly_session_goal) {
                $goalEventId = $user->id.':'.$week['weekKey'];
                $already = XpEntry::where([
                    'source_event_type' => 'WEEKLY_GOAL',
                    'source_event_id' => $goalEventId,
                    'rule_version' => 'v1',
                ])->exists();

                if (! $already) {
                    XpEntry::create([
                        'user_id' => $user->id,
                        'amount' => 100,
                        'rule_version' => 'v1',
                        'source_event_type' => 'WEEKLY_GOAL',
                        'source_event_id' => $goalEventId,
                        'note' => "Completed weekly consistency goal ({$user->weekly_session_goal} sessions)!",
                    ]);
                    $xpAwarded += 100;
                }
            }

            Milestone::firstOrCreate(
                ['user_id' => $user->id, 'code' => 'FIRST_REP'],
                [
                    'title' => 'First Rep',
                    'description' => 'Saved your very first workout on Gym Up.',
                    'achieved_at' => now(),
                ]
            );

            $sharedPostId = null;
            if (! empty($validated['shareToCrewId']) && $visibility !== 'PRIVATE') {
                $membership = CrewMembership::where('crew_id', $validated['shareToCrewId'])
                    ->where('user_id', $user->id)
                    ->where('status', 'ACTIVE')
                    ->first();

                if ($membership) {
                    $capped = min($weeklyCount, $user->weekly_session_goal);
                    $body = "Self-reported session logged · {$capped}/{$user->weekly_session_goal} toward this week's goal.";
                    if ($workout->note) {
                        $body .= " — \"{$workout->note}\"";
                    }
                    $post = CrewPost::create([
                        'crew_id' => $membership->crew_id,
                        'author_id' => $user->id,
                        'type' => 'MOMENT',
                        'title' => "{$workout->title} ({$workout->duration_min} min)",
                        'body' => $body,
                        'workout_id' => $workout->id,
                    ]);
                    $sharedPostId = $post->id;
                }
            }

            return [
                'workout' => $workout->toArray(),
                'weekly_count' => $weeklyCount,
                'xp_awarded' => $xpAwarded,
                'shared_post_id' => $sharedPostId,
            ];
        });

        return response()->json(Camel::keys($result), 201);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $user = CurrentUser::resolve($request);
        if (! $user) {
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        $workout = WorkoutSession::where('id', $id)->where('user_id', $user->id)->first();
        if (! $workout) {
            return response()->json(['error' => 'Workout not found.'], 404);
        }

        DB::transaction(function () use ($user, $workout) {
            $workout->delete();

            $originalXp = XpEntry::where([
                'source_event_type' => 'WORKOUT_LOGGED',
                'source_event_id' => $workout->id,
                'rule_version' => 'v1',
            ])->first();

            if ($originalXp) {
                XpEntry::firstOrCreate(
                    [
                        'source_event_type' => 'REVERSAL',
                        'source_event_id' => $workout->id,
                        'rule_version' => 'v1',
                    ],
                    [
                        'user_id' => $user->id,
                        'amount' => -$originalXp->amount,
                        'note' => 'Reversed XP for deleted workout: '.$workout->title,
                    ]
                );
            }
        });

        return response()->json(['ok' => true]);
    }
}
