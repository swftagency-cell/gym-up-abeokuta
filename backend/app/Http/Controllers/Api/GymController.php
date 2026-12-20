<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Gym;
use App\Models\VisitRequest;
use App\Support\Audit;
use App\Support\Camel;
use App\Support\CurrentUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class GymController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $area = strtolower(trim((string) $request->query('area', '')));
        $maxBudgetNgn = (int) $request->query('maxBudgetNgn', 0);
        $equipment = strtolower(trim((string) $request->query('equipment', '')));
        $womenOnly = $request->query('womenOnly') === 'true';

        $gyms = Gym::with(['plans' => fn ($q) => $q->where('is_active', true)->orderBy('price_kobo')])
            ->withCount(['crews', 'entitlements'])
            ->where('is_verified', true)
            ->orderBy('name')
            ->get();

        $formatted = $gyms->map(function (Gym $gym) {
            $monthlyPlan = $gym->plans->filter(fn ($p) => $p->is_active && $p->duration_days >= 28 && $p->duration_days <= 31)->min('price_kobo');
            $arr = $gym->toArray();
            $arr['lowest_monthly_kobo'] = $monthlyPlan;

            return $arr;
        })->filter(function (array $g) use ($area, $maxBudgetNgn, $equipment, $womenOnly) {
            if ($area !== '' && ! str_contains(strtolower(($g['locality'] ?? '').' '.$g['area'].' '.$g['address'].' '.$g['name']), $area)) {
                return false;
            }
            if ($maxBudgetNgn > 0 && ($g['lowest_monthly_kobo'] === null || $g['lowest_monthly_kobo'] > $maxBudgetNgn * 100)) {
                return false;
            }
            if ($equipment !== '') {
                $matched = collect($g['equipment'] ?? [])->contains(
                    fn ($eq) => str_contains(strtolower((string) $eq), $equipment)
                );
                if (! $matched) {
                    return false;
                }
            }
            if ($womenOnly && empty($g['women_only_sessions'])) {
                return false;
            }

            return true;
        })->values()->all();

        return response()->json(Camel::keys(['gyms' => $formatted]));
    }

    public function requestVisit(Request $request, string $slug): JsonResponse
    {
        $user = CurrentUser::resolve($request);
        if (! $user) {
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        $gym = Gym::where('slug', $slug)->first();
        if (! $gym || ! $gym->is_verified || $gym->is_closed) {
            return response()->json([
                'error' => 'This gym listing is currently unavailable for visit requests.',
            ], 400);
        }

        $validated = $request->validate([
            'planId' => ['nullable', 'string'],
            'preferredDate' => ['required', 'string', 'min:4', 'max:40'],
            'note' => ['nullable', 'string', 'max:300'],
        ]);

        $visit = VisitRequest::create([
            'user_id' => $user->id,
            'gym_id' => $gym->id,
            'plan_id' => $validated['planId'] ?? null,
            'preferred_date' => $validated['preferredDate'],
            'note' => isset($validated['note']) && trim($validated['note']) !== '' ? trim($validated['note']) : null,
            'status' => 'PENDING',
        ])->load(['gym:id,name,area,manager_contact', 'plan']);

        Audit::log($user->id, 'GYM_VISIT_REQUESTED', 'GYM', $gym->id, [
            'visitId' => $visit->id,
            'preferredDate' => $visit->preferred_date,
        ]);

        return response()->json(Camel::keys(['visit' => $visit->toArray()]), 201);
    }
}
