<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Crew;
use App\Models\CrewPost;
use App\Models\Entitlement;
use App\Models\Gym;
use App\Models\VisitRequest;
use App\Support\Audit;
use App\Support\Camel;
use App\Support\CurrentUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Blueprint M06 & Section 15:
 * Staff ONLY see their own gym's operational records and member access eligibility —
 * NEVER private workouts, body measurements, or scanned calorie logs.
 */
class StaffController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $user = CurrentUser::resolve($request);
        if (! $user) {
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        if (! in_array($user->role, ['GYM_STAFF', 'OPERATOR'], true)) {
            return response()->json(['error' => 'Forbidden: Gym Staff role required.'], 403);
        }

        $gymId = $user->staff_gym_id ?? ($user->role === 'OPERATOR' ? Gym::orderBy('name')->value('id') : null);
        if (! $gymId) {
            return response()->json(['error' => 'No assigned gym found.'], 404);
        }

        $gym = Gym::with('plans')->find($gymId);

        $visitRequests = VisitRequest::with([
            'user:id,display_name,area',
            'plan:id,name,price_kobo',
        ])->where('gym_id', $gymId)->orderByDesc('created_at')->get();

        // Strictly select ONLY access identity columns (id, display_name, email)
        $entitlements = Entitlement::with(['user:id,display_name,email'])
            ->where('gym_id', $gymId)
            ->orderByDesc('created_at')
            ->get();

        $crew = Crew::with([
            'posts' => fn ($q) => $q->where('is_hidden', false)
                ->orderByDesc('created_at')
                ->limit(10)
                ->with('author:id,display_name,role'),
        ])->where('gym_id', $gymId)->where('type', 'GYM_CREW')->first();

        return response()->json(Camel::keys([
            'gym' => $gym?->toArray(),
            'visit_requests' => $visitRequests->toArray(),
            'entitlements' => $entitlements->toArray(),
            'crew' => $crew?->toArray(),
        ]));
    }

    public function update(Request $request): JsonResponse
    {
        $user = CurrentUser::resolve($request);
        if (! $user || ! in_array($user->role, ['GYM_STAFF', 'OPERATOR'], true)) {
            return response()->json(['error' => 'Forbidden'], 403);
        }

        $gymId = $user->staff_gym_id ?? ($user->role === 'OPERATOR' ? Gym::orderBy('name')->value('id') : null);
        if (! $gymId) {
            return response()->json(['error' => 'No assigned gym.'], 404);
        }

        $action = (string) $request->input('action', '');

        if ($action === 'UPDATE_VISIT') {
            $validated = $request->validate([
                'visitId' => ['required', 'string'],
                'status' => ['required', Rule::in(['CONFIRMED', 'VISITED', 'CANCELLED'])],
            ]);

            $visit = VisitRequest::find($validated['visitId']);
            if (! $visit || $visit->gym_id !== $gymId) {
                return response()->json(['error' => 'Visit request not found for your gym.'], 404);
            }

            $visit->update(['status' => $validated['status']]);
            Audit::log($user->id, 'STAFF_VISIT_UPDATED', 'VISIT_REQUEST', $visit->id, [
                'status' => $validated['status'],
            ]);

            return response()->json(Camel::keys(['ok' => true, 'visit' => $visit->toArray()]));
        }

        if ($action === 'VALIDATE_QR') {
            $validated = $request->validate([
                'qrToken' => ['required', 'string', 'min:3'],
            ]);

            $token = strtoupper(trim($validated['qrToken']));
            $ent = Entitlement::with('user:id,display_name')->where('qr_token', $token)->first();

            if (! $ent || $ent->gym_id !== $gymId) {
                return response()->json([
                    'valid' => false,
                    'reason' => 'No entitlement found for this gym. Use manual roster check and log an exception.',
                ]);
            }

            if ($ent->status !== 'ACTIVE' || $ent->end_at->isPast()) {
                return response()->json([
                    'valid' => false,
                    'status' => $ent->status,
                    'memberName' => $ent->user->display_name,
                    'reason' => $ent->status === 'PENDING_PAYMENT'
                        ? 'Payment is still pending — cannot grant active access yet.'
                        : 'Membership entitlement has expired or is inactive.',
                ]);
            }

            Audit::log($user->id, 'STAFF_QR_VALIDATED', 'ENTITLEMENT', $ent->id);

            return response()->json([
                'valid' => true,
                'memberName' => $ent->user->display_name,
                'planName' => $ent->plan_name_snapshot,
                'endAt' => $ent->end_at->toISOString(),
                'note' => 'Entitlement verified (proves access eligibility only, not completed workout).',
            ]);
        }

        if ($action === 'POST_ANNOUNCEMENT') {
            $validated = $request->validate([
                'title' => ['required', 'string', 'min:3', 'max:120'],
                'body' => ['required', 'string', 'min:5', 'max:800'],
            ]);

            $crew = Crew::where('gym_id', $gymId)->where('type', 'GYM_CREW')->first();
            if (! $crew) {
                return response()->json(['error' => 'Gym crew not found.'], 404);
            }

            $post = CrewPost::create([
                'crew_id' => $crew->id,
                'author_id' => $user->id,
                'type' => 'ANNOUNCEMENT',
                'title' => trim($validated['title']),
                'body' => trim($validated['body']),
                'is_pinned' => true,
            ]);

            return response()->json(Camel::keys(['ok' => true, 'post' => $post->toArray()]));
        }

        if ($action === 'UPDATE_LISTING') {
            $validated = $request->validate([
                'openingHours' => ['nullable', 'string', 'min:4', 'max:200'],
                'isClosed' => ['nullable', 'boolean'],
            ]);

            $gym = Gym::findOrFail($gymId);
            $updates = ['verified_at' => now()];
            if (! empty($validated['openingHours'])) {
                $updates['opening_hours'] = $validated['openingHours'];
            }
            if (array_key_exists('isClosed', $validated) && $validated['isClosed'] !== null) {
                $updates['is_closed'] = (bool) $validated['isClosed'];
            }
            $gym->update($updates);

            Audit::log($user->id, 'GYM_LISTING_UPDATED', 'GYM', $gym->id, [
                'isClosed' => $gym->is_closed,
            ]);

            return response()->json(Camel::keys(['ok' => true, 'gym' => $gym->toArray()]));
        }

        return response()->json(['error' => 'Invalid staff action.'], 400);
    }
}
