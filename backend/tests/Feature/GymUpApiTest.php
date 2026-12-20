<?php

namespace Tests\Feature;

use App\Models\Entitlement;
use App\Models\MerchantOffer;
use App\Models\Order;
use App\Models\User;
use App\Support\SessionToken;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpClientRequest;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class GymUpApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        // The two seeded sessions (yesterday and two days ago) must be in this test week.
        $this->travelTo(now('Africa/Lagos')->startOfWeek(1)->addDays(2)->setTime(12,0)->utc());
        $this->seed(DatabaseSeeder::class);
    }

    private function cookieHeaderFor(string $email): array
    {
        $user = User::where('email', $email)->firstOrFail();
        $token = SessionToken::sign(['userId' => $user->id, 'version' => 0, 'expires' => time() + 3600, 'role' => $user->role]);

        return ['Cookie' => 'gymup_session='.$token];
    }

    public function test_health_and_me_endpoints_return_seeded_pilot_context(): void
    {
        $this->withHeaders($this->cookieHeaderFor('femi@gymup.ng'));
        $this->getJson('/api/health')
            ->assertOk()
            ->assertJsonPath('service', 'gym-up-php-backend');

        $this->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('backend', 'laravel-php')
            ->assertJsonPath('user.email', 'femi@gymup.ng')
            ->assertJsonPath('summary.weeklyWorkouts', 2)
            ->assertJsonPath('summary.todayCalories', 440);
    }

    public function test_scan_and_track_calories_enforces_user_confirmation_and_matches_nigerian_dishes(): void
    {
        $this->withHeaders($this->cookieHeaderFor('femi@gymup.ng'));
        $this->getJson('/api/nutrition/foods?q=jollof')
            ->assertOk()
            ->assertJsonPath('foods.0.name', 'Jollof Rice (Party Style)');

        $this->getJson('/api/nutrition/scan-barcode?code=6151100001012')
            ->assertOk()
            ->assertJsonPath('found', true)
            ->assertJsonPath('source', 'LOCAL_LIBRARY')
            ->assertJsonPath('item.name', 'Indomie Instant Noodles (Prepared + Egg)');

        $scan = $this->postJson('/api/nutrition/scan-photo', [
            'mealHint' => 'amala, ewedu, grilled fish',
        ])->assertOk()->json();

        $names = array_column($scan['items'], 'name');
        $this->assertContains('Amala (Yam Flour Swallow)', $names);
        $this->assertContains('Ewedu & Gbegiri Combo', $names);
        $this->assertContains('Grilled Titus / Mackerel Fish', $names);

        // Blueprint p.12 guardrail: unconfirmed estimate must be rejected
        $this->postJson('/api/nutrition/meals', [
            'mealType' => 'LUNCH',
            'source' => 'AI_PHOTO',
            'userConfirmed' => false,
            'items' => $scan['items'],
        ])->assertStatus(400);

        // Confirmed estimate saves privately and awards daily check-in XP once
        $saved = $this->postJson('/api/nutrition/meals', [
            'mealType' => 'LUNCH',
            'source' => 'AI_PHOTO',
            'userConfirmed' => true,
            'items' => array_slice($scan['items'], 0, 2),
        ])->assertCreated()->json();

        $this->assertSame('PRIVATE', $saved['mealLog']['visibility']);
        $this->assertSame(15, $saved['xpAwarded']);
    }

    public function test_workout_logging_is_idempotent_and_deletion_reverses_xp(): void
    {
        $this->withHeaders($this->cookieHeaderFor('femi@gymup.ng'));
        $key = 'offline-retry-key-001';

        $first = $this->postJson('/api/workouts', [
            'title' => 'Upper Body Push',
            'category' => 'Strength',
            'durationMin' => 45,
            'clientIdempotencyKey' => $key,
        ])->assertCreated()->json();

        // 3rd workout hits weekly goal (3): +50 session + 100 weekly goal = 150 XP
        $this->assertSame(150, $first['xpAwarded']);

        // Duplicate retry returns deduplicated without double-awarding XP
        $second = $this->postJson('/api/workouts', [
            'title' => 'Upper Body Push',
            'category' => 'Strength',
            'durationMin' => 45,
            'clientIdempotencyKey' => $key,
        ])->assertOk()->json();

        $this->assertTrue($second['deduplicated']);
        $this->assertSame(0, $second['xpAwarded']);

        // Deleting reverses the session XP auditably
        $this->deleteJson('/api/workouts/'.$first['workout']['id'])->assertOk();

        $workouts = $this->getJson('/api/workouts')->assertOk()->json();
        $this->assertSame(200, $workouts['totalXp']); // 100 initial + 150 - 50 reversal
    }

    public function test_gym_staff_privacy_boundary_and_qr_validation(): void
    {
        $this->withHeaders($this->cookieHeaderFor('femi@gymup.ng'));
        // Regular member blocked from staff endpoint
        $this->getJson('/api/gyms/staff')->assertStatus(403);

        // Staff member accesses only own gym operational data (no workouts or mealLogs keys)
        $headers = $this->cookieHeaderFor('staff@olumostrength.ng');
        $staffView = $this->withHeaders($headers)->getJson('/api/gyms/staff')->assertOk()->json();

        $this->assertSame('olumo-strength-house-kuto', $staffView['gym']['slug']);
        $entUser = $staffView['entitlements'][0]['user'];
        $this->assertArrayNotHasKey('workouts', $entUser);
        $this->assertArrayNotHasKey('mealLogs', $entUser);

        $qrToken = Entitlement::firstOrFail()->qr_token;
        $this->withHeaders($headers)->patchJson('/api/gyms/staff', [
            'action' => 'VALIDATE_QR',
            'qrToken' => $qrToken,
        ])->assertOk()->assertJsonPath('valid', true);
    }

    public function test_duplicate_voucher_redemption_fails(): void
    {
        $this->withHeaders($this->cookieHeaderFor('femi@gymup.ng'));
        $offer = MerchantOffer::firstOrFail();

        $this->postJson('/api/offers', ['offerId' => $offer->id])->assertCreated();
        $this->postJson('/api/offers', ['offerId' => $offer->id])->assertStatus(409);
    }

    public function test_paystack_webhook_rejects_bad_signature_wrong_amount_and_deduplicates(): void
    {
        config(['gymup.paystack.webhook_secret' => 'test-webhook-secret']);

        $member = User::where('email', 'femi@gymup.ng')->firstOrFail();
        $order = Order::create([
            'user_id' => $member->id,
            'kind' => 'CREATOR_PROGRAM',
            'amount_kobo' => 1000000,
            'currency' => 'NGN',
            'status' => 'PENDING',
            'provider_ref' => 'ORD-TESTREF01',
            'idempotency_key' => 'idem-webhook-1',
            'price_snapshot' => ['title' => 'Beginner Plan', 'priceKobo' => 1000000],
        ]);

        $badAmountBody = json_encode([
            'event' => 'charge.success',
            'data' => ['reference' => $order->provider_ref, 'amount' => 500000, 'currency' => 'NGN'],
        ]);
        $badSig = hash_hmac('sha512', $badAmountBody, 'wrong-secret');

        // Invalid signature -> 401
        $this->call('POST', '/api/webhooks/paystack', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_X_PAYSTACK_SIGNATURE' => $badSig,
        ], $badAmountBody)->assertStatus(401);

        // Valid signature but wrong amount -> 422
        $validSigWrongAmt = hash_hmac('sha512', $badAmountBody, 'test-webhook-secret');
        $this->call('POST', '/api/webhooks/paystack', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_X_PAYSTACK_SIGNATURE' => $validSigWrongAmt,
        ], $badAmountBody)->assertStatus(422);

        // Valid signature & exact amount -> 200 PAID
        $goodBody = json_encode([
            'event' => 'charge.success',
            'data' => ['reference' => $order->provider_ref, 'amount' => 1000000, 'currency' => 'NGN'],
        ]);
        $goodSig = hash_hmac('sha512', $goodBody, 'test-webhook-secret');

        $this->call('POST', '/api/webhooks/paystack', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_X_PAYSTACK_SIGNATURE' => $goodSig,
        ], $goodBody)->assertOk()->assertJsonPath('deduplicated', false);

        // Duplicate webhook delivery -> 200 deduplicated
        $this->call('POST', '/api/webhooks/paystack', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_X_PAYSTACK_SIGNATURE' => $goodSig,
        ], $goodBody)->assertOk()->assertJsonPath('deduplicated', true);
    }

    public function test_chatgpt_ui_feed_and_update_endpoints_power_community_marketplace_and_sync(): void
    {
        // Guest feed
        $guestFeed = $this->getJson('/api/feed')->assertOk()->json();
        $this->assertFalse($guestFeed['signed']);
        $this->assertSame('guest', $guestFeed['scope']);
        $this->assertGreaterThanOrEqual(7, count($guestFeed['items']));
        $this->assertFalse(collect($guestFeed['items'])->contains('id', 'whey'));
        // Private plan content must NOT leak to non-buyers
        $foundation = collect($guestFeed['items'])->firstWhere('id', 'foundation');
        $this->assertNull($foundation['content']);

        // Signed-in Femi feed
        $femiHeaders = $this->cookieHeaderFor('femi@gymup.ng');
        $signedFeed = $this->withHeaders($femiHeaders)->getJson('/api/feed')->assertOk()->json();
        $this->assertTrue($signedFeed['signed']);
        $this->assertSame('femi', $signedFeed['me']);
        $this->assertNotEmpty($signedFeed['savedState']['meals']);

        // Femi books a real gym visit at Forge Fitness
        $forgeId = $signedFeed['gyms'][0]['id'];
        $this->withHeaders($femiHeaders)->postJson('/api/update', [
            'op' => 'book_visit',
            'gymId' => $forgeId,
            'day' => now()->addDays(3)->toDateString(),
            'note' => 'First strength session',
        ])->assertOk();

        config(['gymup.require_test_checkout' => false]);
        // Femi requests Strong Foundations training plan from Ada
        $orderRes = $this->withHeaders($femiHeaders)->postJson('/api/update', [
            'op' => 'request',
            'id' => 'foundation',
            'qty' => 1,
        ])->assertCreated()->json();
        $orderId = $orderRes['id'];

        // Ada accepts and releases the training plan -> Femi now receives private `content`
        $adaHeaders = $this->cookieHeaderFor('ada@gymup.ng');
        $this->withHeaders($adaHeaders)->postJson('/api/update', [
            'op' => 'status',
            'id' => $orderId,
            'status' => 'Accepted',
        ])->assertOk();

        $this->withHeaders($adaHeaders)->postJson('/api/update', [
            'op' => 'status',
            'id' => $orderId,
            'status' => 'Released',
        ])->assertOk();

        $afterRelease = $this->withHeaders($femiHeaders)->getJson('/api/feed')->assertOk()->json();
        $myOrder = collect($afterRelease['orders'])->firstWhere('id', $orderId);
        $this->assertSame('Released', $myOrder['status']);
        $this->assertStringContainsString('Week 1', (string) $myOrder['content']);

        // Operator approves Supplement held in Review
        $opsHeaders = $this->cookieHeaderFor('ops@gymup.ng');
        $this->withHeaders($opsHeaders)->postJson('/api/update', [
            'op' => 'moderate_item',
            'id' => 'whey',
            'status' => 'Listed',
        ])->assertOk();
    }

    public function test_vertex_ai_express_gemini_scanner_sends_valid_payload_and_works_in_guest_mode(): void
    {
        config([
            'gymup.demo_fallback' => false,
            'gymup.gemini_api_key' => 'AQ.test-vertex-express-key',
            'gymup.gemini_model' => 'gemini-2.5-flash',
        ]);

        Http::fake([
            'https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent*' => Http::response([
                'candidates' => [[
                    'content' => [
                        'role' => 'model',
                        'parts' => [[
                            'text' => json_encode([
                                'detectedSummary' => 'Smoky party jollof rice with grilled chicken thigh and fried plantain.',
                                'confidence' => 'HIGH',
                                'items' => [
                                    [
                                        'name' => 'Jollof Rice (Party Style)',
                                        'quantity' => 1.5,
                                        'unitLabel' => '1 cooking spoon (~150g)',
                                        'caloriesKcal' => 240,
                                        'proteinG' => 5.0,
                                        'carbsG' => 42.0,
                                        'fatG' => 6.5,
                                    ],
                                    [
                                        'name' => 'Grilled Chicken Thigh',
                                        'quantity' => 1,
                                        'unitLabel' => '1 piece (~130g)',
                                        'caloriesKcal' => 250,
                                        'proteinG' => 29.0,
                                        'carbsG' => 0.0,
                                        'fatG' => 14.0,
                                    ],
                                ],
                            ]),
                        ]],
                    ],
                ]],
            ], 200),
        ]);

        $this->getJson('/api/health')
            ->assertOk()
            ->assertJsonPath('geminiConfigured', true);

        // Guest scan (no session cookie, demo_fallback=false) must succeed with GEMINI_LIVE
        $scan = $this->postJson('/api/nutrition/scan-photo', [
            'imageBase64' => 'data:image/jpeg;base64,'.base64_encode('fake-jpeg-bytes'),
            'mimeType' => 'image/jpeg',
            'mealHint' => 'jollof and chicken',
        ])->assertOk()->json();

        $this->assertSame('GEMINI_LIVE', $scan['mode']);
        $this->assertSame('HIGH', $scan['confidence']);
        $this->assertCount(2, $scan['items']);
        $this->assertSame('Jollof Rice (Party Style)', $scan['items'][0]['name']);

        Http::assertSent(function (HttpClientRequest $request) {
            $body = $request->data();

            return str_starts_with($request->url(), 'https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent')
                && ($body['contents'][0]['role'] ?? null) === 'user'
                && isset($body['contents'][0]['parts'][1]['inlineData']['mimeType'])
                && $body['contents'][0]['parts'][1]['inlineData']['data'] === base64_encode('fake-jpeg-bytes');
        });
    }
}
