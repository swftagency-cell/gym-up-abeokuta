<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Challenge;
use App\Models\ChallengeEnrollment;
use App\Models\Crew;
use App\Models\CrewComment;
use App\Models\CrewMembership;
use App\Models\CrewPost;
use App\Models\ModerationReport;
use App\Models\UserBlock;
use App\Models\WorkoutSession;
use App\Support\Audit;
use App\Support\Camel;
use App\Support\CurrentUser;
use App\Support\Lagos;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class CrewController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = CurrentUser::resolve($request);
        if (! $user) {
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        $blockedIds = UserBlock::where('blocker_id', $user->id)->pluck('blocked_user_id')->all();

        $crews = Crew::with([
            'gym:id,name,area',
            'memberships' => fn ($q) => $q->whereIn('status', ['ACTIVE', 'MUTED'])
                ->select(['id', 'crew_id', 'user_id', 'role', 'status']),
            'posts' => function ($q) use ($blockedIds) {
                $q->where('is_hidden', false)
                    ->when(! empty($blockedIds), fn ($sub) => $sub->whereNotIn('author_id', $blockedIds))
                    ->orderByDesc('is_pinned')
                    ->orderByDesc('created_at')
                    ->limit(25)
                    ->with([
                        'author:id,display_name,role',
                        'comments' => fn ($cq) => $cq->where('is_hidden', false)
                            ->when(! empty($blockedIds), fn ($sub) => $sub->whereNotIn('author_id', $blockedIds))
                            ->orderBy('created_at')
                            ->with('author:id,display_name,role'),
                    ]);
            },
        ])->orderBy('created_at')->get();

        $challenge = Challenge::with(['enrollments.user:id,display_name', 'enrollments.gym:id,name,area'])
            ->where('is_active', true)
            ->first();

        $challengeView = null;
        if ($challenge) {
            $week = Lagos::weekBounds();
            $enrolledUserIds = $challenge->enrollments->pluck('user_id')->all();

            $countsByUser = WorkoutSession::whereIn('user_id', $enrolledUserIds)
                ->whereBetween('performed_at', [$week['start'], $week['end']])
                ->selectRaw('user_id, count(*) as total')
                ->groupBy('user_id')
                ->pluck('total', 'user_id');

            $totalEnrolled = $challenge->enrollments->count();
            $metGoalCount = $challenge->enrollments->filter(
                fn ($e) => ((int) ($countsByUser[$e->user_id] ?? 0)) >= $e->weekly_goal_snapshot
            )->count();

            $myEnrollment = $challenge->enrollments->firstWhere('user_id', $user->id);

            $challengeView = [
                'id' => $challenge->id,
                'title' => $challenge->title,
                'description' => $challenge->description,
                'start_date' => $challenge->start_date->toISOString(),
                'end_date' => $challenge->end_date->toISOString(),
                'rules' => $challenge->rules,
                'min_cohort_per_gym' => $challenge->min_cohort_per_gym,
                'total_enrolled' => $totalEnrolled,
                'met_goal_count' => $metGoalCount,
                'city_completion_pct' => $totalEnrolled > 0 ? (int) round(($metGoalCount / $totalEnrolled) * 100) : 0,
                'is_enrolled' => (bool) $myEnrollment,
                'my_weekly_goal' => $myEnrollment?->weekly_goal_snapshot ?? $user->weekly_session_goal,
                'my_weekly_count' => (int) ($countsByUser[$user->id] ?? 0),
            ];
        }

        $crewsFormatted = $crews->map(function (Crew $c) use ($user) {
            $myMembership = $c->memberships->firstWhere('user_id', $user->id);
            $arr = $c->toArray();
            $arr['member_count'] = $c->memberships->count();
            $arr['is_member'] = (bool) $myMembership;
            $arr['my_status'] = $myMembership?->status;

            return $arr;
        })->all();

        return response()->json(Camel::keys([
            'crews' => $crewsFormatted,
            'challenge' => $challengeView,
        ]));
    }

    public function action(Request $request): JsonResponse
    {
        $user = CurrentUser::resolve($request);
        if (! $user) {
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        $action = (string) $request->input('action', '');

        if ($action === 'JOIN') {
            $validated = $request->validate(['crewId' => ['required', 'string']]);
            CrewMembership::updateOrCreate(
                ['crew_id' => $validated['crewId'], 'user_id' => $user->id],
                ['status' => 'ACTIVE', 'joined_at' => now()]
            );

            return response()->json(['ok' => true]);
        }

        if ($action === 'LEAVE') {
            $validated = $request->validate(['crewId' => ['required', 'string']]);
            CrewMembership::where('crew_id', $validated['crewId'])
                ->where('user_id', $user->id)
                ->update(['status' => 'LEFT']);

            return response()->json(['ok' => true]);
        }

        if ($action === 'TOGGLE_MUTE') {
            $validated = $request->validate(['crewId' => ['required', 'string']]);
            $current = CrewMembership::where('crew_id', $validated['crewId'])
                ->where('user_id', $user->id)
                ->first();
            if (! $current) {
                return response()->json(['error' => 'Not a crew member.'], 404);
            }
            $next = $current->status === 'MUTED' ? 'ACTIVE' : 'MUTED';
            $current->update(['status' => $next]);

            return response()->json(['ok' => true, 'status' => $next]);
        }

        if ($action === 'CREATE_POST') {
            $validated = $request->validate([
                'crewId' => ['required', 'string'],
                'title' => ['nullable', 'string', 'max:120'],
                'body' => ['required', 'string', 'min:2', 'max:1000'],
                'type' => ['nullable', Rule::in(['POST', 'EVENT'])],
            ]);

            $member = CrewMembership::where('crew_id', $validated['crewId'])
                ->where('user_id', $user->id)
                ->first();
            if (! $member || in_array($member->status, ['LEFT', 'REVOKED'], true)) {
                return response()->json(['error' => 'Join the crew before posting.'], 403);
            }

            $post = CrewPost::create([
                'crew_id' => $validated['crewId'],
                'author_id' => $user->id,
                'type' => $validated['type'] ?? 'POST',
                'title' => isset($validated['title']) && trim($validated['title']) !== '' ? trim($validated['title']) : null,
                'body' => trim($validated['body']),
            ])->load('author:id,display_name,role');

            return response()->json(Camel::keys(['ok' => true, 'post' => $post->toArray()]), 201);
        }

        if ($action === 'CREATE_COMMENT') {
            $validated = $request->validate([
                'postId' => ['required', 'string'],
                'body' => ['required', 'string', 'min:1', 'max:500'],
            ]);

            $comment = CrewComment::create([
                'post_id' => $validated['postId'],
                'author_id' => $user->id,
                'body' => trim($validated['body']),
            ])->load('author:id,display_name,role');

            return response()->json(Camel::keys(['ok' => true, 'comment' => $comment->toArray()]), 201);
        }

        if ($action === 'ENCOURAGE') {
            $validated = $request->validate(['postId' => ['required', 'string']]);
            $post = CrewPost::findOrFail($validated['postId']);
            $post->increment('encouragement_count');

            return response()->json(['ok' => true, 'encouragementCount' => $post->fresh()->encouragement_count]);
        }

        if ($action === 'REPORT') {
            $validated = $request->validate([
                'targetType' => ['required', Rule::in(['POST', 'COMMENT', 'USER'])],
                'targetId' => ['required', 'string'],
                'reason' => ['required', 'string', 'min:3', 'max:400'],
                'severity' => ['nullable', Rule::in(['ROUTINE', 'FINANCIAL_OR_SAFETY', 'CRITICAL'])],
            ]);

            $severity = $validated['severity'] ?? 'ROUTINE';

            $report = ModerationReport::create([
                'reporter_id' => $user->id,
                'target_type' => $validated['targetType'],
                'target_id' => $validated['targetId'],
                'reason' => trim($validated['reason']),
                'severity' => $severity,
                'status' => 'OPEN',
            ]);

            // Blueprint p.20: Critical threats immediately restrict content pending review
            if ($severity === 'CRITICAL' && $validated['targetType'] === 'POST') {
                CrewPost::where('id', $validated['targetId'])->update(['is_hidden' => true]);
            }

            Audit::log($user->id, 'MODERATION_REPORT_FILED', $validated['targetType'], $validated['targetId'], [
                'reportId' => $report->id,
                'severity' => $severity,
            ]);

            return response()->json(['ok' => true, 'reportId' => $report->id], 201);
        }

        if ($action === 'BLOCK_USER') {
            $validated = $request->validate(['blockedUserId' => ['required', 'string']]);
            if ($validated['blockedUserId'] === $user->id) {
                return response()->json(['error' => 'Cannot block yourself.'], 400);
            }

            UserBlock::firstOrCreate([
                'blocker_id' => $user->id,
                'blocked_user_id' => $validated['blockedUserId'],
            ]);

            return response()->json(['ok' => true]);
        }

        return response()->json(['error' => 'Invalid crew action.'], 400);
    }

    public function joinChallenge(Request $request): JsonResponse
    {
        $user = CurrentUser::resolve($request);
        if (! $user) {
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        $validated = $request->validate([
            'challengeId' => ['required', 'string'],
            'weeklyGoalSnapshot' => ['nullable', 'integer', 'min:1', 'max:7'],
            'gymId' => ['nullable', 'string'],
        ]);

        $enrollment = ChallengeEnrollment::updateOrCreate(
            ['challenge_id' => $validated['challengeId'], 'user_id' => $user->id],
            [
                'gym_id' => $validated['gymId'] ?? null,
                'weekly_goal_snapshot' => (int) ($validated['weeklyGoalSnapshot'] ?? $user->weekly_session_goal),
                'joined_at' => now(),
            ]
        );

        return response()->json(Camel::keys(['ok' => true, 'enrollment' => $enrollment->toArray()]), 201);
    }
}
