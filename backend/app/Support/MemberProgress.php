<?php

namespace App\Support;

use App\Models\MealLog;
use App\Models\User;
use App\Models\UserAppState;
use App\Models\WorkoutSession;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

final class MemberProgress
{
    // Explicit allowlist. Raw photos, Health imports, weights and device settings never belong here.
    private const FIELDS = [
        'onboarded' => 'boolean', 'name' => 'string|max:60', 'place' => 'string|max:60',
        'cal' => 'integer|min:1|max:99999', 'goal' => 'integer|min:1|max:30',
        'joined' => 'boolean', 'start' => 'date_format:Y-m-d',
        'personal.fullName' => 'string|max:60', 'personal.focus' => 'string|max:90',
        'personal.experience' => 'string|max:60', 'personal.steps' => 'integer|min:1|max:999999',
        'personal.p' => 'integer|min:1|max:9999', 'personal.c' => 'integer|min:1|max:9999',
        'personal.f' => 'integer|min:1|max:9999', 'personal.unit' => 'in:lb,kg',
    ];

    public static function preferences(array $input): array
    {
        return Validator::make($input, self::FIELDS)->validated();
    }

    public static function retained(array $data): array
    {
        return self::preferences($data) + array_intersect_key($data, array_flip([
            'trainingWeek','usualMeals','libraryVersions','profileHidden','confirmation','verifiedEmail'
        ]));
    }

    public static function patch(User $user, array $input): void
    {
        $changes = self::preferences($input);
        DB::transaction(function () use ($user, $changes) {
            $member = User::whereKey($user->id)->lockForUpdate()->firstOrFail();
            $row = UserAppState::firstOrNew(['user_id' => $member->id]);
            $row->state_json = array_replace_recursive(self::retained($row->state_json ?? []), $changes);
            $row->save();
            if (isset($changes['cal'])) {
                $member->daily_calorie_goal = $changes['cal'];
            }
            if (isset($changes['goal'])) {
                $member->weekly_session_goal = $changes['goal'];
            }
            if (isset($changes['personal']['focus'])) {
                $member->primary_goal = $changes['personal']['focus'];
            }
            $member->save();
        });
    }

    public static function read(User $user): array
    {
        $row = UserAppState::where('user_id', $user->id)->first();
        $data = self::preferences($row?->state_json ?? []);
        $data += array_intersect_key($row?->state_json ?? [], array_flip(['trainingWeek','usualMeals','libraryVersions']));
        $data['workouts'] = $user->workouts()->latest('performed_at')->latest('id')->get()
            ->map(fn (WorkoutSession $w) => [
                'serverId' => $w->id, 'idem' => $w->client_idempotency_key,
                'title' => $w->title, 'category' => $w->category, 'mins' => $w->duration_min,
                'setLog' => $w->set_log ?? [],
                'day' => $w->performed_at->timezone(Lagos::TZ)->toDateString(),
            ])->all();
        $data['meals'] = $user->mealLogs()->with('items')->latest('logged_at')->latest('id')->get()
            ->map(fn (MealLog $m) => [
                'serverId' => $m->id, 'idem' => $m->client_idempotency_key,
                'name' => $m->items->pluck('name')->join(' + '), 'slot' => ucfirst(strtolower($m->meal_type)),
                'day' => $m->logged_at->timezone(Lagos::TZ)->toDateString(),
                'kcal' => $m->total_calories_kcal, 'p' => $m->total_protein_g, 'c' => $m->total_carbs_g, 'f' => $m->total_fat_g,
            ])->all();

        return $data;
    }
}
