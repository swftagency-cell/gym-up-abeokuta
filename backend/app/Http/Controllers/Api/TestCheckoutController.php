<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\HubMember;
use App\Models\HubOrder;
use App\Support\CurrentUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class TestCheckoutController extends Controller
{
    public static function enabled(): bool
    {
        return str_starts_with((string) config('gymup.paystack.secret_key'), 'sk_test_');
    }

    public function start(Request $request, string $id): JsonResponse
    {
        $user = CurrentUser::resolveExplicit($request);
        abort_unless($user, 401);
        abort_unless(self::enabled(), 503);
        $buyer = HubMember::where('user_id', $user->id)->firstOrFail();

        return DB::transaction(function () use ($user, $id, $buyer) {
            $order = HubOrder::where('buyer', $buyer->id)->lockForUpdate()->findOrFail($id);
            abort_unless($order->status === 'Accepted' && ! $order->test_paid_at, 409);
            if ($order->checkout_url) {
                return response()->json(['url' => $order->checkout_url]);
            }
            $ref = 'GYMTEST-'.Str::ulid();
            $response = Http::asJson()->withToken(config('gymup.paystack.secret_key'))->timeout(12)
                ->post('https://api.paystack.co/transaction/initialize', [
                    'email' => $user->email, 'currency' => 'NGN', 'reference' => $ref,
                    'amount' => $order->price * $order->qty * 100,
                    'callback_url' => rtrim(config('app.url'), '/').'/?checkout='.$order->id,
                ]);
            $url = $response->json('data.authorization_url');
            abort_unless($response->successful() && $response->json('status') === true &&
              $response->json('data.reference') === $ref && is_string($url) &&
              str_starts_with($url, 'https://checkout.paystack.com/'), 502);
            $order->update(['checkout_ref' => $ref, 'checkout_url' => $url]);

            return response()->json(['url' => $url]);
        });
    }

    public function verify(Request $request, string $id): JsonResponse
    {
        $user = CurrentUser::resolveExplicit($request);
        abort_unless($user, 401);
        $buyer = HubMember::where('user_id', $user->id)->firstOrFail();
        $order = HubOrder::where('buyer', $buyer->id)->findOrFail($id);
        abort_unless($order->checkout_ref, 409);

        return self::confirm($order->checkout_ref);
    }

    public static function confirm(string $ref): JsonResponse
    {
        abort_unless(self::enabled(), 503);
        $order = HubOrder::where('checkout_ref', $ref)->firstOrFail();
        if ($order->test_paid_at) {
            return response()->json(['ok' => true, 'deduplicated' => true]);
        }
        $response = Http::withToken(config('gymup.paystack.secret_key'))->timeout(12)
            ->get('https://api.paystack.co/transaction/verify/'.rawurlencode($ref));
        $data = $response->json('data');
        abort_unless($response->successful() && $response->json('status') === true &&
         ($data['domain'] ?? '') === 'test' && ($data['status'] ?? '') === 'success' &&
         ($data['reference'] ?? '') === $ref && ($data['currency'] ?? '') === 'NGN' &&
         ($data['amount'] ?? null) === $order->price * $order->qty * 100, 422);

        return DB::transaction(function () use ($ref) {
            $locked = HubOrder::where('checkout_ref', $ref)->lockForUpdate()->firstOrFail();
            if ($locked->test_paid_at) {
                return response()->json(['ok' => true, 'deduplicated' => true]);
            }
            abort_unless($locked->status === 'Accepted', 409);
            $locked->update(['test_paid_at' => now(), 'checkout_url' => null, 'status' => $locked->category === 'Plans' ? 'Released' : 'Accepted']);

            return response()->json(['ok' => true]);
        });
    }
}
