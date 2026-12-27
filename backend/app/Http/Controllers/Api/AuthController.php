<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ConsentRecord;
use App\Models\Entitlement;
use App\Models\MealLog;
use App\Models\Milestone;
use App\Models\User;
use App\Models\WorkoutSession;
use App\Models\XpEntry;
use App\Support\Audit;
use App\Support\Camel;
use App\Support\CurrentUser;
use App\Support\Lagos;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;

class AuthController extends Controller
{
    public function me(Request $request): JsonResponse
    {
        $user = CurrentUser::resolve($request);
        if (! $user) {
            return response()->json(['user' => null, 'demoAccounts' => []]);
        }

        $week = Lagos::weekBounds();
        $day = Lagos::dayBounds();

        $weeklyWorkouts = WorkoutSession::where('user_id', $user->id)
            ->whereBetween('performed_at', [$week['start'], $week['end']])
            ->count();

        $todayMeals = MealLog::where('user_id', $user->id)
            ->whereBetween('logged_at', [$day['start'], $day['end']])
            ->get();

        $totalXp = (int) XpEntry::where('user_id', $user->id)->sum('amount');

        $entitlements = Entitlement::with('gym:id,name,slug,area,manager_contact')
            ->where('user_id', $user->id)
            ->orderByDesc('created_at')
            ->get();

        $milestones = Milestone::where('user_id', $user->id)
            ->orderByDesc('achieved_at')
            ->get();

        $demoAccounts = User::whereIn('email', config('gymup.show_demo_roster') ? config('gymup.demo_accounts') : [])
            ->orderBy('role')
            ->get(['id', 'email', 'display_name', 'role']);

        return response()->json(Camel::keys([
            'backend' => 'laravel-php',
            'user' => [
                'id' => $user->id,
                'email' => $user->email,
                'display_name' => $user->display_name,
                'role' => $user->role,
                'area' => $user->area,
                'primary_goal' => $user->primary_goal,
                'weekly_session_goal' => $user->weekly_session_goal,
                'daily_calorie_goal' => $user->daily_calorie_goal,
                'daily_protein_goal_g' => $user->daily_protein_goal_g,
                'default_visibility' => $user->default_visibility,
                'quiet_hours_start' => $user->quiet_hours_start,
                'quiet_hours_end' => $user->quiet_hours_end,
                'workout_reminders' => $user->workout_reminders,
                'crew_digests' => $user->crew_digests,
                'marketing_consent' => $user->marketing_consent,
                'research_consent' => $user->research_consent,
                'comeback_mode_active' => $user->comeback_mode_active,
                'deletion_requested_at' => $user->deletion_requested_at?->toISOString(),
                'staff_gym' => $user->staffGym?->toArray(),
                'creator_profile' => $user->creatorProfile ? [
                    'id' => $user->creatorProfile->id,
                    'display_name' => $user->creatorProfile->display_name,
                ] : null,
            ],
            'summary' => [
                'weekly_workouts' => $weeklyWorkouts,
                'weekly_goal' => $user->weekly_session_goal,
                'total_xp' => $totalXp,
                'today_meal_count' => $todayMeals->count(),
                'today_calories' => (int) $todayMeals->sum('total_calories_kcal'),
                'today_protein_g' => round((float) $todayMeals->sum('total_protein_g'), 1),
                'today_carbs_g' => round((float) $todayMeals->sum('total_carbs_g'), 1),
                'today_fat_g' => round((float) $todayMeals->sum('total_fat_g'), 1),
            ],
            'entitlements' => $entitlements->toArray(),
            'milestones' => $milestones->toArray(),
            'feature_flags' => config('gymup.features'),
            'demo_accounts' => $demoAccounts->toArray(),
        ]));
    }

    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['nullable', 'string'],
            'remember' => ['sometimes', 'boolean'],
            'demoSwitch' => ['nullable', 'boolean'],
        ]);

        $email = strtolower(trim($validated['email']));
        $user = User::where('email', $email)->first();

        if (! $user || CurrentUser::reserved($email)) {
            return response()->json(['error' => 'Invalid email or password.'], 401);
        }

        if (
            ! empty($validated['demoSwitch'])
            && config('gymup.show_demo_roster', false)
            && in_array($email, config('gymup.demo_accounts', []), true)
        ) {
            Audit::log($user->id, 'DEMO_ROLE_SWITCH', 'USER', $user->id, ['role' => $user->role]);

            return response()
                ->json(['ok' => true, 'role' => $user->role, 'displayName' => $user->display_name])
                ->withCookie(CurrentUser::makeCookie($user, $request->boolean('remember')));
        }

        if (empty($validated['password']) || ! Hash::check($validated['password'], $user->password)) {
            return response()->json(['error' => 'Invalid email or password.'], 401);
        }

        Audit::log($user->id,'SIGNED_IN','USER',$user->id);
        return response()
            ->json(['ok' => true, 'role' => $user->role, 'displayName' => $user->display_name])
            ->withCookie(CurrentUser::makeCookie($user, $request->boolean('remember')));
    }

    public function register(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string', 'min:10', 'max:72'],
            'displayName' => ['required', 'string', 'min:2', 'max:60'],
            'area' => ['nullable', 'string', 'max:80'],
            'primaryGoal' => ['nullable', 'string', 'max:120'],
            'weeklySessionGoal' => ['nullable', 'integer', 'min:1', 'max:7'],
            'dailyCalorieGoal' => ['nullable', 'integer', 'min:1000', 'max:6000'],
            'remember' => ['sometimes', 'boolean'],
            'isAdultConfirmed' => ['required', 'boolean'],
            'marketingConsent' => ['nullable', 'boolean'],
        ]);

        if (! $validated['isAdultConfirmed']) {
            return response()->json([
                'error' => "Gym Up's closed pilot is currently for adults (18+) only.",
            ], 400);
        }

        $email = strtolower(trim($validated['email']));
        if (CurrentUser::reserved($email) || User::where('email', $email)->exists()) {
            return response()->json(['error' => 'An account with that email already exists.'], 409);
        }

        $marketing = (bool) ($validated['marketingConsent'] ?? false);

        $user = User::create([
            'email' => $email,
            'password' => $validated['password'],
            'display_name' => trim($validated['displayName']),
            'area' => trim($validated['area'] ?? ''),
            'primary_goal' => trim($validated['primaryGoal'] ?? 'Build consistent training habits'),
            'weekly_session_goal' => (int) ($validated['weeklySessionGoal'] ?? 3),
            'daily_calorie_goal' => $validated['dailyCalorieGoal'] ?? null,
            'default_visibility' => 'PRIVATE',
            'is_adult_confirmed' => true,
            'marketing_consent' => $marketing,
        ]);

        foreach ([
            ['consent_type' => 'SERVICE_TERMS', 'granted' => true],
            ['consent_type' => 'PRIVACY_NOTICE', 'granted' => true],
            ['consent_type' => 'MARKETING', 'granted' => $marketing],
        ] as $c) {
            ConsentRecord::create(array_merge($c, ['user_id' => $user->id]));
        }

        Audit::log($user->id, 'USER_REGISTERED', 'USER', $user->id);

        return response()
            ->json(['ok' => true, 'id' => $user->id], 201)
            ->withCookie(CurrentUser::makeCookie($user, $request->boolean('remember')));
    }

    public function forgot(Request $request): JsonResponse
    {
        abort_unless(config('gymup.recovery'), 503, 'Email recovery is not available yet.');
        $email = strtolower($request->validate(['email' => 'required|email'])['email']);
        if (! CurrentUser::reserved($email)) {
            ResetPassword::toMailUsing([\App\Support\AccountEmail::class, 'reset']);
            try {
                Password::sendResetLink(['email' => $email]);
            } catch (\Symfony\Component\Mailer\Exception\TransportExceptionInterface) {
                // Keep the same response for registered and unknown addresses.
                logger()->warning('Password reset email delivery failed.');
            }
        }

        return response()->json(['ok' => true]);
    }

    public function recover(Request $request): JsonResponse
    {
        abort_unless(config('gymup.recovery'), 503);
        $input = $request->validate(['email' => 'required|email', 'token' => 'required|string', 'password' => 'required|string|min:10|max:72|confirmed']);
        $result = Password::reset($input, function (User $user, $password) {
            $user->password = $password;
            CurrentUser::forgetDevices($user);
            Audit::log($user->id,'PASSWORD_RESET','USER',$user->id);
            $user->session_version++;
            $user->save();
        });

        return $result === Password::PASSWORD_RESET
            ? response()->json(['ok' => true])->withCookie(CurrentUser::expireCookie())
            : response()->json(['error' => 'This link is invalid or expired. Request a new link.'], 422);
    }

    public function logout(Request $request): JsonResponse
    {
        if ($user = CurrentUser::resolveExplicit($request)) {
            CurrentUser::revoke($user, $request->attributes->get('gymDevice'));
        }
        return response()
            ->json(['ok' => true])
            ->withCookie(CurrentUser::expireCookie());
    }
}
