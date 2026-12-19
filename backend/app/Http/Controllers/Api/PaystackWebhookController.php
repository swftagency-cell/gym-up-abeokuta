<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Entitlement;
use App\Models\MembershipPlan;
use App\Models\Order;
use App\Support\Audit;
use App\Support\SessionToken;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Blueprint Section 16 (S13): Signed Paystack Webhook Verification & Idempotent Fulfilment.
 * Rejects invalid HMAC-SHA512 signatures, wrong amounts/currencies, and handles duplicate
 * webhook retries idempotently without granting duplicate entitlements.
 */
class PaystackWebhookController extends Controller
{
    public function handle(Request $request): JsonResponse
    {
        $secret = (string) (config('gymup.paystack.webhook_secret') ?: config('gymup.paystack.secret_key'));
        if ($secret === '') {
            return response()->json(['error' => 'Paystack webhook secret not configured.'], 503);
        }

        $rawBody = $request->getContent();
        $signature = (string) $request->header('x-paystack-signature', '');
        $expected = hash_hmac('sha512', $rawBody, $secret);

        if ($signature === '' || ! hash_equals($expected, $signature)) {
            return response()->json(['error' => 'Invalid webhook signature.'], 401);
        }

        $payload = json_decode($rawBody, true);
        if (! is_array($payload) || ($payload['event'] ?? '') !== 'charge.success') {
            return response()->json(['ok' => true, 'ignored' => true]);
        }

        $data = $payload['data'] ?? [];
        $reference = (string) ($data['reference'] ?? '');
        $amountKobo = (int) ($data['amount'] ?? 0);
        $currency = strtoupper((string) ($data['currency'] ?? ''));

        if (str_starts_with($reference, 'GYMTEST-')) {
            return TestCheckoutController::confirm($reference);
        }
        $order = Order::where('provider_ref', $reference)->first();
        if (! $order) {
            return response()->json(['error' => 'Order reference not found.'], 404);
        }

        // Non-negotiable test case (Blueprint p.25): wrong price/currency payment rejected
        if ($currency !== $order->currency || $amountKobo !== $order->amount_kobo) {
            Audit::log(null, 'PAYMENT_AMOUNT_MISMATCH', 'ORDER', $order->id, [
                'expectedKobo' => $order->amount_kobo,
                'receivedKobo' => $amountKobo,
                'currency' => $currency,
            ]);

            return response()->json(['error' => 'Payment amount or currency mismatch.'], 422);
        }

        // Duplicate webhook handled once (idempotent)
        $result = DB::transaction(function () use ($order) {
            $locked = Order::lockForUpdate()->findOrFail($order->id);
            if ($locked->status === 'PAID') {
                return ['deduplicated' => true];
            }

            $locked->update(['status' => 'PAID']);

            if ($locked->kind === 'MEMBERSHIP' && $locked->gym_id) {
                $plan = $locked->plan_id ? MembershipPlan::find($locked->plan_id) : null;
                $days = $plan?->duration_days ?? 30;

                Entitlement::firstOrCreate(
                    ['order_id' => $locked->id],
                    [
                        'user_id' => $locked->user_id,
                        'gym_id' => $locked->gym_id,
                        'plan_name_snapshot' => $locked->price_snapshot['planName'] ?? ($plan?->name ?? 'Membership'),
                        'price_kobo_snapshot' => $locked->amount_kobo,
                        'terms_snapshot' => $locked->price_snapshot['terms'] ?? "{$days} calendar days (Africa/Lagos).",
                        'status' => 'ACTIVE',
                        'start_at' => now(),
                        'end_at' => now()->addDays($days),
                        'qr_token' => SessionToken::shortToken('PASS'),
                        'qr_expires_at' => now()->addMinutes(15),
                    ]
                );
            }

            Audit::log($locked->user_id, 'PAYMENT_VERIFIED_WEBHOOK', 'ORDER', $locked->id, [
                'providerRef' => $locked->provider_ref,
            ]);

            return ['deduplicated' => false];
        });

        return response()->json(['ok' => true] + $result);
    }
}
