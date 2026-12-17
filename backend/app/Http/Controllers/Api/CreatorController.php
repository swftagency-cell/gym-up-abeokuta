<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CreatorProfile;
use App\Models\CreatorProgram;
use App\Models\Order;
use App\Support\Audit;
use App\Support\Camel;
use App\Support\CurrentUser;
use App\Support\SessionToken;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CreatorController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = CurrentUser::resolve($request);

        $creators = CreatorProfile::with([
            'programs' => fn ($q) => $q->where('is_approved', true)->where('is_published', true)->orderBy('price_kobo'),
        ])->get();

        $myOrders = $user
            ? Order::where('user_id', $user->id)->where('kind', 'CREATOR_PROGRAM')->orderByDesc('created_at')->get()
            : collect();

        return response()->json(Camel::keys([
            'live_checkout_enabled' => (bool) config('gymup.features.liveCheckout', false),
            'creators' => $creators->toArray(),
            'my_orders' => $myOrders->toArray(),
        ]));
    }

    public function createOrder(Request $request): JsonResponse
    {
        $user = CurrentUser::resolve($request);
        if (! $user) {
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        $validated = $request->validate([
            'programId' => ['required', 'string'],
            'suitabilityConfirmed' => ['required', 'boolean'],
            'idempotencyKey' => ['nullable', 'string', 'min:4', 'max:120'],
        ]);

        if (! $validated['suitabilityConfirmed']) {
            return response()->json([
                'error' => 'Please confirm you have read the program scope and suitability notes.',
            ], 400);
        }

        $program = CreatorProgram::with('creator')->find($validated['programId']);
        if (! $program || ! $program->is_approved || ! $program->is_published) {
            return response()->json(['error' => 'Program not available.'], 404);
        }

        $idempotencyKey = $validated['idempotencyKey'] ?? "prog-{$user->id}-{$program->id}-".now()->timestamp;

        $existing = Order::where('idempotency_key', $idempotencyKey)->first();
        if ($existing) {
            return response()->json(Camel::keys(['order' => $existing->toArray(), 'deduplicated' => true]));
        }

        $liveCheckout = (bool) config('gymup.features.liveCheckout', false);

        $order = Order::create([
            'user_id' => $user->id,
            'kind' => 'CREATOR_PROGRAM',
            'program_id' => $program->id,
            'amount_kobo' => $program->price_kobo,
            'currency' => 'NGN',
            'status' => 'PENDING', // Blueprint p.19: never active until payment verified
            'provider_ref' => SessionToken::shortToken('ORD'),
            'idempotency_key' => $idempotencyKey,
            'price_snapshot' => [
                'title' => $program->title,
                'creatorName' => $program->creator->display_name,
                'priceKobo' => $program->price_kobo,
                'versionDate' => $program->version_date,
                'refundPolicy' => $program->refund_policy,
                'deliveryFormat' => $program->delivery_format,
            ],
        ]);

        Audit::log($user->id, 'CREATOR_ORDER_CREATED', 'ORDER', $order->id, [
            'amountKobo' => $order->amount_kobo,
            'liveCheckoutEnabled' => $liveCheckout,
        ]);

        return response()->json(Camel::keys([
            'order' => $order->toArray(),
            'message' => $liveCheckout
                ? 'Order initialized on PHP backend. Redirecting to verified payment checkout...'
                : 'Pilot request recorded on PHP backend (Status: PENDING). Live Paystack checkout is currently gated off; the creator will verify payment and deliver manually per pilot terms.',
        ]), 201);
    }
}
