<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\FoodItem;
use App\Models\MealLog;
use App\Models\XpEntry;
use App\Services\NutritionScanner;
use App\Support\Camel;
use App\Support\CurrentUser;
use App\Support\Lagos;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class NutritionController extends Controller
{
    public function foods(Request $request): JsonResponse
    {
        $q = strtolower(trim((string) $request->query('q', '')));
        $category = trim((string) $request->query('category', ''));

        $query = FoodItem::orderBy('name');
        if ($category !== '' && $category !== 'ALL') {
            $query->where('category', $category);
        }

        $items = $query->get();

        if ($q !== '') {
            $items = $items->filter(function (FoodItem $item) use ($q) {
                $hay = strtolower($item->name.' '.$item->local_aliases.' '.($item->barcode ?? ''));

                return str_contains($hay, $q);
            })->values();
        }

        return response()->json(Camel::keys(['foods' => $items->toArray()]));
    }

    public function scanPhoto(Request $request, NutritionScanner $scanner): JsonResponse
    {
        if (! config('gymup.features.aiMealScan', true)) {
            return response()->json([
                'error' => 'AI meal scanning is currently paused by feature switch.',
            ], 503);
        }

        // Allow both signed-in members and Guest visitors trying Scan Food on the home screen
        $validated = $request->validate([
            'label' => ['sometimes','boolean'],
            'imageBase64' => ['required_if:label,true','nullable', 'string', 'max:6500000'],
            'mimeType' => ['nullable', 'string', 'max:50'],
            'mealHint' => ['nullable', 'string', 'max:240'],
        ]);

        $result = $scanner->scanPhoto(
            $validated['imageBase64'] ?? null,
            $validated['mimeType'] ?? null,
            $validated['mealHint'] ?? null,
            $request->boolean('label')
        );

        return response()->json($result);
    }

    public function scanBarcode(Request $request, NutritionScanner $scanner): JsonResponse
    {
        $code = trim((string) $request->query('code', ''));
        if ($code === '') {
            return response()->json(['error' => 'Provide a barcode value via ?code=...'], 400);
        }

        return response()->json($scanner->lookupBarcode($code));
    }

    public function indexMeals(Request $request): JsonResponse
    {
        $user = CurrentUser::resolve($request);
        if (! $user) {
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        $days = min(30, max(1, (int) $request->query('days', 7)));
        $today = Lagos::dayBounds();
        $since = $today['start']->subDays($days - 1);

        $meals = MealLog::with('items')
            ->where('user_id', $user->id)
            ->where('logged_at', '>=', $since)
            ->orderByDesc('logged_at')
            ->get();

        $todayMeals = $meals->filter(
            fn (MealLog $m) => $m->logged_at >= $today['start'] && $m->logged_at <= $today['end']
        )->values();

        return response()->json(Camel::keys([
            'date_key' => $today['dateKey'],
            'daily_calorie_goal' => $user->daily_calorie_goal,
            'daily_protein_goal_g' => $user->daily_protein_goal_g,
            'today_totals' => [
                'calories_kcal' => (int) $todayMeals->sum('total_calories_kcal'),
                'protein_g' => round((float) $todayMeals->sum('total_protein_g'), 1),
                'carbs_g' => round((float) $todayMeals->sum('total_carbs_g'), 1),
                'fat_g' => round((float) $todayMeals->sum('total_fat_g'), 1),
            ],
            'today_meals' => $todayMeals->toArray(),
            'recent_meals' => $meals->toArray(),
        ]));
    }

    public function storeMeal(Request $request): JsonResponse
    {
        $user = CurrentUser::resolve($request);
        if (! $user) {
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        $validated = $request->validate([
            'clientIdempotencyKey' => ['nullable', 'string', 'max:120'],
            'day' => ['nullable', 'date_format:Y-m-d', 'before_or_equal:'.now(Lagos::TZ)->toDateString()],
            'mealType' => ['required', Rule::in(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'])],
            'source' => ['required', Rule::in(['AI_PHOTO', 'BARCODE', 'LOCAL_LIBRARY', 'MANUAL'])],
            'aiConfidence' => ['nullable', 'string', 'max:30'],
            'userConfirmed' => ['required', 'boolean'],
            'note' => ['nullable', 'string', 'max:300'],
            'items' => ['required', 'array', 'min:1', 'max:20'],
            'items.*.foodItemId' => ['nullable', 'string'],
            'items.*.name' => ['required', 'string', 'min:1', 'max:120'],
            'items.*.quantity' => ['required', 'numeric', 'min:0.1', 'max:25'],
            'items.*.unitLabel' => ['required', 'string', 'min:1', 'max:80'],
            'items.*.caloriesKcal' => ['required', 'numeric', 'min:0', 'max:5000'],
            'items.*.proteinG' => ['required', 'numeric', 'min:0', 'max:300'],
            'items.*.carbsG' => ['required', 'numeric', 'min:0', 'max:600'],
            'items.*.fatG' => ['required', 'numeric', 'min:0', 'max:300'],
        ]);

        // Blueprint p.12 safety guardrail: require explicit user confirmation of portion estimates
        if (! $validated['userConfirmed']) {
            return response()->json([
                'error' => 'Please review and confirm your portion estimates before saving.',
            ], 400);
        }

        $computedItems = array_map(function (array $item) {
            $qty = round((float) $item['quantity'], 2);

            return [
                'food_item_id' => ! empty($item['foodItemId']) ? $item['foodItemId'] : null,
                'name' => trim($item['name']),
                'quantity' => $qty,
                'unit_label' => trim($item['unitLabel']),
                'calories_kcal' => (int) round(((float) $item['caloriesKcal']) * $qty),
                'protein_g' => round(((float) $item['proteinG']) * $qty, 1),
                'carbs_g' => round(((float) $item['carbsG']) * $qty, 1),
                'fat_g' => round(((float) $item['fatG']) * $qty, 1),
            ];
        }, $validated['items']);

        $totalCalories = array_sum(array_column($computedItems, 'calories_kcal'));
        $totalProtein = round(array_sum(array_column($computedItems, 'protein_g')), 1);
        $totalCarbs = round(array_sum(array_column($computedItems, 'carbs_g')), 1);
        $totalFat = round(array_sum(array_column($computedItems, 'fat_g')), 1);

        $key = $validated['clientIdempotencyKey'] ?? null;
        if ($key && ($prior = $user->mealLogs()->withTrashed()->where('client_idempotency_key', $key)->first())) {
            return response()->json(['mealLog' => ['id' => $prior->id], 'deduplicated' => true, 'xpAwarded' => 0]);
        }
        $logged = ! empty($validated['day']) ? CarbonImmutable::parse($validated['day'].' 12:00:00', Lagos::TZ)->utc() : now();
        $today = Lagos::dayBounds($logged);

        $result = DB::transaction(function () use ($user, $validated, $computedItems, $totalCalories, $totalProtein, $totalCarbs, $totalFat, $today, $logged, $key) {
            $meal = MealLog::create([
                'user_id' => $user->id,
                'meal_type' => $validated['mealType'],
                'logged_at' => $logged,
                'client_idempotency_key' => $key,
                'source' => $validated['source'],
                'total_calories_kcal' => $totalCalories,
                'total_protein_g' => $totalProtein,
                'total_carbs_g' => $totalCarbs,
                'total_fat_g' => $totalFat,
                'ai_confidence' => $validated['aiConfidence'] ?? null,
                'user_confirmed' => true,
                'note' => isset($validated['note']) && trim($validated['note']) !== '' ? trim($validated['note']) : null,
                'visibility' => 'PRIVATE',
            ]);

            $meal->items()->createMany($computedItems);

            // Gentle, non-punitive consistency XP (+15 XP max once per Lagos day)
            $xpAwarded = 0;
            $dailyEventId = $user->id.':'.$today['dateKey'];
            $already = XpEntry::where([
                'source_event_type' => 'MEAL_LOG_DAILY',
                'source_event_id' => $dailyEventId,
                'rule_version' => 'v1',
            ])->exists();

            if (! $already) {
                XpEntry::create([
                    'user_id' => $user->id,
                    'amount' => 15,
                    'rule_version' => 'v1',
                    'source_event_type' => 'MEAL_LOG_DAILY',
                    'source_event_id' => $dailyEventId,
                    'note' => 'Mindful nutrition check-in logged',
                ]);
                $xpAwarded = 15;
            }

            return [
                'meal_log' => $meal->load('items')->toArray(),
                'xp_awarded' => $xpAwarded,
            ];
        });

        return response()->json(Camel::keys($result), 201);
    }

    public function destroyMeal(Request $request, string $id): JsonResponse
    {
        $user = CurrentUser::resolve($request);
        if (! $user) {
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        $meal = MealLog::where('id', $id)->where('user_id', $user->id)->first();
        if (! $meal) {
            return response()->json(['error' => 'Meal log not found.'], 404);
        }

        $meal->delete();

        return response()->json(['ok' => true]);
    }
}
