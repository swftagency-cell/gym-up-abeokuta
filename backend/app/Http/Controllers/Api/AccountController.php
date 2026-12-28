<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ConsentRecord;
use App\Models\Entitlement;
use App\Models\HubMember;
use App\Models\HubOrder;
use App\Models\MealLog;
use App\Models\Milestone;
use App\Models\Order;
use App\Models\UserAppState;
use App\Models\WorkoutSession;
use App\Models\XpEntry;
use App\Support\Audit;
use App\Support\Camel;
use App\Support\CurrentUser;
use App\Support\MemberProgress;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

class AccountController extends Controller
{
    public function update(Request $request): JsonResponse
    {
        $user = CurrentUser::resolve($request);
        if (! $user) {
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        $validated = $request->validate([
            'displayName' => ['sometimes', 'string', 'min:2', 'max:60'],
            'area' => ['sometimes', 'string', 'min:2', 'max:80'],
            'primaryGoal' => ['sometimes', 'string', 'min:2', 'max:140'],
            'weeklySessionGoal' => ['sometimes', 'integer', 'min:1', 'max:7'],
            'dailyCalorieGoal' => ['nullable', 'integer', 'min:1000', 'max:6000'],
            'dailyProteinGoalG' => ['nullable', 'integer', 'min:20', 'max:350'],
            'defaultVisibility' => ['sometimes', Rule::in(['PRIVATE', 'CREW', 'PUBLIC'])],
            'quietHoursStart' => ['sometimes', 'string', 'max:10'],
            'quietHoursEnd' => ['sometimes', 'string', 'max:10'],
            'workoutReminders' => ['sometimes', 'boolean'],
            'crewDigests' => ['sometimes', 'boolean'],
            'marketingConsent' => ['sometimes', 'boolean'],
            'comebackModeActive' => ['sometimes', 'boolean'],
            'requestDeletion' => ['sometimes', 'boolean'],
        ]);

        $map = [
            'displayName' => 'display_name',
            'area' => 'area',
            'primaryGoal' => 'primary_goal',
            'weeklySessionGoal' => 'weekly_session_goal',
            'dailyCalorieGoal' => 'daily_calorie_goal',
            'dailyProteinGoalG' => 'daily_protein_goal_g',
            'defaultVisibility' => 'default_visibility',
            'quietHoursStart' => 'quiet_hours_start',
            'quietHoursEnd' => 'quiet_hours_end',
            'workoutReminders' => 'workout_reminders',
            'crewDigests' => 'crew_digests',
            'marketingConsent' => 'marketing_consent',
            'comebackModeActive' => 'comeback_mode_active',
        ];

        $updates = [];
        foreach ($map as $inputKey => $column) {
            if (array_key_exists($inputKey, $validated)) {
                $updates[$column] = $validated[$inputKey];
            }
        }

        if (array_key_exists('requestDeletion', $validated)) {
            $updates['deletion_requested_at'] = $validated['requestDeletion'] ? now() : null;
        }

        $user->update($updates);

        if (array_key_exists('marketingConsent', $validated)) {
            ConsentRecord::create([
                'user_id' => $user->id,
                'consent_type' => 'MARKETING',
                'granted' => (bool) $validated['marketingConsent'],
            ]);
        }

        if (array_key_exists('requestDeletion', $validated)) {
            Audit::log(
                $user->id,
                $validated['requestDeletion'] ? 'ACCOUNT_DELETION_REQUESTED' : 'ACCOUNT_DELETION_CANCELLED',
                'USER',
                $user->id
            );
        }

        return response()->json(Camel::keys(['ok' => true, 'user' => $user->fresh()->toArray()]));
    }

    public function export(Request $request): Response|JsonResponse
    {
        $user = CurrentUser::resolve($request);
        if (! $user) {
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        Audit::log($user->id, 'DATA_EXPORT_DOWNLOADED', 'USER', $user->id);

        $memberId = HubMember::where('user_id', $user->id)->value('id');
        $payload = Camel::keys([
            'saved_library' => array_intersect_key(UserAppState::where('user_id',$user->id)->first()?->state_json ?? [], array_flip(['trainingWeek','usualMeals','profileHidden'])),
            'preferences' => MemberProgress::preferences(UserAppState::where('user_id', $user->id)->first()?->state_json ?? []),
            'marketplace_enquiries' => $memberId ? \Illuminate\Support\Facades\DB::table('listing_questions')
                ->where('buyer',$memberId)->orWhere('seller',$memberId)->get(['listing','sent','question','answered','answer'])->toArray() : [],
            'marketplace_orders' => $memberId ? HubOrder::where('buyer', $memberId)->orWhere('seller', $memberId)->get()->map(function ($order) use ($memberId) {
                if ($order->buyer === $memberId && $order->status !== 'Released') {
                    $order->content = null;
                }

                return $order->toArray();
            })->all() : [],
            'visits' => $user->visitRequests()->get()->toArray(),
            'beta_feedback' => \App\Models\AuditEvent::where('actor_id',$user->id)->where('action','BETA_REPORT')->get(['created_at','metadata'])->toArray(),
            'exported_at' => now()->toISOString(),
            'timezone' => 'Africa/Lagos',
            'backend' => 'laravel-php',
            'profile' => [
                'display_name' => $user->display_name,
                'email' => $user->email,
                'area' => $user->area,
                'primary_goal' => $user->primary_goal,
                'weekly_session_goal' => $user->weekly_session_goal,
                'daily_calorie_goal' => $user->daily_calorie_goal,
                'default_visibility' => $user->default_visibility,
            ],
            'workouts' => WorkoutSession::where('user_id', $user->id)->orderByDesc('performed_at')->get()->toArray(),
            'meal_logs' => MealLog::with('items')->where('user_id', $user->id)->orderByDesc('logged_at')->get()->toArray(),
            'milestones' => Milestone::where('user_id', $user->id)->get()->toArray(),
            'xp_entries' => XpEntry::where('user_id', $user->id)->get()->toArray(),
            'entitlements' => Entitlement::with('gym:id,name,area')->where('user_id', $user->id)->get()->toArray(),
            'orders' => Order::where('user_id', $user->id)->get()->toArray(),
            'consents' => ConsentRecord::where('user_id', $user->id)->get()->toArray(),
        ]);

        return response(json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES), 200, [
            'Content-Type' => 'application/json',
            'Cache-Control' => 'private, no-store',
            'Content-Disposition' => 'attachment; filename="gym-up-personal-export.json"',
        ]);
    }
}
