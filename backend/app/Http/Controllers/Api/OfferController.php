<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\MerchantOffer;
use App\Models\OfferClaim;
use App\Support\Audit;
use App\Support\Camel;
use App\Support\CurrentUser;
use App\Support\SessionToken;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class OfferController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = CurrentUser::resolve($request);

        $offers = MerchantOffer::where('is_active', true)
            ->orderBy('expires_at')
            ->when($user, fn ($q) => $q->with(['claims' => fn ($cq) => $cq->where('user_id', $user->id)]))
            ->get();

        $formatted = $offers->map(function (MerchantOffer $o) {
            $arr = $o->toArray();
            $arr['remaining_stock'] = max(0, $o->total_stock - $o->claimed_count);
            $arr['my_claim'] = isset($arr['claims'][0]) ? $arr['claims'][0] : null;

            return $arr;
        })->all();

        return response()->json(Camel::keys([
            'enabled' => (bool) config('gymup.features.rewards', true),
            'offers' => $formatted,
        ]));
    }

    public function claim(Request $request): JsonResponse
    {
        if (! config('gymup.features.rewards', true)) {
            return response()->json(['error' => 'Funded offers are currently paused.'], 503);
        }

        $user = CurrentUser::resolve($request);
        if (! $user) {
            return response()->json(['error' => 'Unauthorized'], 401);
        }

        $validated = $request->validate(['offerId' => ['required', 'string']]);

        try {
            $claim = DB::transaction(function () use ($user, $validated) {
                $offer = MerchantOffer::lockForUpdate()->find($validated['offerId']);
                if (! $offer || ! $offer->is_active || $offer->expires_at->isPast()) {
                    throw new RuntimeException('OFFER_UNAVAILABLE');
                }
                if ($offer->claimed_count >= $offer->total_stock) {
                    throw new RuntimeException('OUT_OF_STOCK');
                }
                if (OfferClaim::where('offer_id', $offer->id)->where('user_id', $user->id)->exists()) {
                    throw new RuntimeException('ALREADY_CLAIMED');
                }

                $offer->increment('claimed_count');

                return OfferClaim::create([
                    'offer_id' => $offer->id,
                    'user_id' => $user->id,
                    'claim_code' => SessionToken::shortToken('VCH'),
                    'status' => 'CLAIMED',
                    'claimed_at' => now(),
                ]);
            });

            Audit::log($user->id, 'OFFER_CLAIMED', 'MERCHANT_OFFER', $validated['offerId'], [
                'claimCode' => $claim->claim_code,
            ]);

            return response()->json(Camel::keys(['ok' => true, 'claim' => $claim->toArray()]), 201);
        } catch (RuntimeException $e) {
            return match ($e->getMessage()) {
                'ALREADY_CLAIMED' => response()->json([
                    'error' => 'You have already claimed this offer (one voucher per member).',
                ], 409),
                'OUT_OF_STOCK' => response()->json([
                    'error' => 'All merchant-funded vouchers for this campaign have been claimed.',
                ], 409),
                default => response()->json(['error' => 'Offer is no longer available.'], 400),
            };
        }
    }
}
