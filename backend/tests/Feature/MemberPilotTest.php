<?php

namespace Tests\Feature;

use App\Models\HubOrder;
use App\Models\User;
use App\Models\UserAppState;
use App\Models\VisitRequest;
use App\Support\CurrentUser;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class MemberPilotTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['gymup.show_demo_roster' => false, 'gymup.gemini_api_key' => '', 'gymup.paystack.secret_key' => '']);
        Http::preventStrayRequests();
        $this->seed();
    }

    public function test_health_requires_a_populated_food_catalogue(): void
    {
        $this->getJson('/api/health')->assertOk()
            ->assertJsonPath('ok', true)
            ->assertJsonPath('storage', config('database.default'));

        \Illuminate\Support\Facades\DB::table('food_items')->delete();
        $this->getJson('/api/health')->assertStatus(503)->assertJsonPath('ok', false);
    }

    private function asMember($email = 'femi@gymup.ng'): User
    {
        $member = User::whereEmail($email)->firstOrFail();
        $this->withHeaders(['Cookie' => 'gymup_session='.CurrentUser::makeCookie($member)->getValue()]);

        return $member;
    }

    public function test_sign_in_persistence_is_opt_in(): void
    {
        $credentials = ['email'=>'session@example.test', 'password'=>'sample-password-local'];
        $response = $this->postJson('/api/auth/register', $credentials + [
            'displayName'=>'Test user', 'isAdultConfirmed'=>true,
        ])->assertCreated();
        $session = $response->getCookie('gymup_session', false);
        $this->assertSame(0, $session->getExpiresTime());
        $this->assertTrue($session->isHttpOnly());
        $payload = \App\Support\SessionToken::verify($session->getValue());
        $this->assertEqualsWithDelta(43200, $payload['expires'] - time(), 5);
        $remembered = $this->postJson('/api/auth/login', $credentials + ['remember'=>true])
            ->assertOk()->getCookie('gymup_session', false);
        $this->assertEqualsWithDelta(14 * 86400, $remembered->getExpiresTime() - time(), 5);
        $this->postJson('/api/auth/logout')->assertOk()->assertCookieExpired('gymup_session');
        $this->assertSame(0, $this->postJson('/api/auth/login', $credentials)
            ->assertOk()->getCookie('gymup_session', false)->getExpiresTime());
    }

    public function test_new_seller_publishes_to_another_account_without_exposing_paid_steps(): void
    {
        $this->asMember('staff@olumostrength.ng');
        $this->postJson('/api/update', ['op'=>'member','name'=>'Test seller','role'=>'Creator'])->assertOk();
        $listing = ['op'=>'item','title'=>'Sample plan','category'=>'Plans','price'=>500,
            'description'=>'A four week plan','terms'=>'One year access','content'=>'Private instructions for buyers'];
        $id = $this->postJson('/api/update', $listing)->assertOk()->json('id');
        $held = $this->postJson('/api/update', array_merge($listing,['category'=>'Supplements','stock'=>2]))->assertOk()->json('id');
        $this->asMember();
        $items = collect($this->getJson('/api/feed')->assertOk()->assertJsonPath('me','femi')->json('items'));
        $this->assertSame('Listed', $items->firstWhere('id',$id)['status']);
        $this->assertNull($items->firstWhere('id',$id)['content']);
        $this->assertFalse($items->contains('id',$held));
    }

    public function test_guest_and_disabled_demo_stay_signed_out(): void
    {
        $this->getJson('/api/feed')->assertOk()->assertJsonPath('signed', false)->assertJsonPath('demoAccounts', []);
        $this->postJson('/api/auth/login', ['email' => 'ops@gymup.ng', 'demoSwitch' => true])->assertUnauthorized();
        $this->getJson('/api/workouts')->assertUnauthorized();
        $this->postJson('/api/nutrition/scan-photo', ['mealHint' => 'Unknown food xyz'])->assertOk()->assertJsonPath('items', []);
    }

    public function test_history_survives_old_settings_and_retries(): void
    {
        $u = $this->asMember();
        $when = now()->subDays(10)->toDateString();
        $body = ['title' => 'Yoga', 'category' => 'Mobility', 'day' => $when, 'durationMin' => 3, 'clientIdempotencyKey' => 'test-yoga'];
        $w = $this->postJson('/api/workouts', $body)->assertCreated()->json('workout.id');
        $this->postJson('/api/workouts', $body)->assertJsonPath('deduplicated', true);
        $food = ['mealType' => 'SNACK', 'source' => 'MANUAL', 'clientIdempotencyKey' => 'test-apple', 'userConfirmed' => true, 'items' => [['name' => 'Apple', 'unitLabel' => 'one', 'quantity' => 1, 'caloriesKcal' => 99, 'proteinG' => 1, 'carbsG' => 22, 'fatG' => 0]]];
        $meal = $this->postJson('/api/nutrition/meals', $food)->assertCreated()->json('mealLog.id');
        $this->postJson('/api/nutrition/meals', $food)->assertJsonPath('deduplicated', true);
        $this->postJson('/api/update', ['op' => 'sync_state', 'state' => ['workouts' => []]])->assertStatus(409);
        $this->postJson('/api/update', ['op' => 'preferences', 'changes' => ['goal' => 4, 'health' => ['steps' => 1200], 'workouts' => [], 'personal' => ['weights' => [1], 'image' => 'test', 'steps' => 9200]]])->assertOk();
        $this->postJson('/api/update', ['op' => 'preferences', 'changes' => ['cal' => 2300]])->assertOk();
        $snapshot = UserAppState::where('user_id', $u->id)->first()->state_json;
        $this->assertArrayNotHasKey('health', $snapshot);
        $this->assertArrayNotHasKey('weights', $snapshot['personal']);
        $this->assertArrayNotHasKey('image', $snapshot['personal']);
        $this->assertArrayNotHasKey('workouts', $snapshot);
        $feed = $this->getJson('/api/feed')->assertOk()->assertJsonPath('savedState.goal', 4)->json('savedState');
        $record = collect($feed['workouts'])->firstWhere('serverId', $w);
        $this->assertSame([$when, 3, 'Mobility'], [$record['day'], $record['mins'], $record['category']]);
        $this->assertSame(1, collect($feed['meals'])->where('serverId', $meal)->count());
        $export = $this->getJson('/api/account/export')->assertOk()->json();
        $this->assertSame(3, collect($export['workouts'])->firstWhere('id', $w)['durationMin']);
        $this->deleteJson('/api/workouts/'.$w)->assertOk();
        $this->deleteJson('/api/nutrition/meals/'.$meal)->assertOk();
        $after = $this->getJson('/api/feed')->json('savedState');
        $this->assertFalse(collect($after['workouts'])->contains('serverId', $w));
        $this->assertFalse(collect($after['meals'])->contains('serverId', $meal));
    }

    public function test_booking_belongs_to_assigned_gym(): void
    {
        $this->asMember();
        $staff = User::whereEmail('staff@olumostrength.ng')->firstOrFail();
        $gym = collect($this->getJson('/api/feed')->json('gyms'))->first(fn ($g) => $g['id'] !== $staff->staff_gym_id);
        $visit = $this->postJson('/api/update', ['op' => 'book_visit', 'gymId' => $gym['id'], 'day' => now()->addDays(2)->toDateString()])->assertOk()->json('id');
        $this->asMember($staff->email);
        $this->postJson('/api/update', ['op' => 'confirm_visit', 'id' => $visit])->assertNotFound();
        $this->assertSame('PENDING', VisitRequest::find($visit)->status);
    }

    public function test_account_recovery_and_session_invalidation(): void
    {
        Notification::fake();
        config(['gymup.recovery' => true]);
        $email = 'review@example.test';
        $this->postJson('/api/auth/register', ['email' => $email, 'password' => 'sample-password-one', 'displayName' => 'Review', 'isAdultConfirmed' => true])->assertCreated();
        $u = $this->asMember($email);
        $this->postJson('/api/auth/forgot', ['email' => $email])->assertOk();
        $notification = Notification::sent($u, ResetPassword::class)->first();
        $this->assertNotNull($notification);
        $this->postJson('/api/auth/recover', ['email' => $email, 'token' => $notification->token, 'password' => 'sample-password-two', 'password_confirmation' => 'sample-password-two'])->assertOk();
        $this->getJson('/api/feed')->assertJsonPath('signed', false);
        $this->postJson('/api/auth/login', ['email' => $email, 'password' => 'sample-password-two'])->assertOk();
    }

    public function test_both_checkout_types_require_verified_test_payments(): void
    {
        $this->asMember();
        $bad = true;
        Http::fake(function ($request) use (&$bad) {
            if ($request->method() === 'POST') {
                return Http::response(['status' => true, 'data' => ['reference' => $request['reference'], 'authorization_url' => 'https://checkout.paystack.com/mock']]);
            }
            $ref = basename($request->url());
            $row = HubOrder::where('checkout_ref', $ref)->firstOrFail();

            return Http::response(['status' => true, 'data' => ['domain' => 'test', 'status' => 'success', 'reference' => $ref, 'amount' => $bad ? 1 : $row->price * $row->qty * 100, 'currency' => 'NGN']]);
        });
        foreach (['Plans', 'Equipment'] as $type) {
            $order = HubOrder::create(['buyer' => 'femi', 'seller' => 'ada', 'listing_id' => 'example', 'category' => $type, 'qty' => $type === 'Plans' ? 1 : 2, 'price' => 2000, 'title' => 'Sample', 'terms' => 'Pilot', 'content' => 'Week 1', 'status' => 'Accepted']);
            $url = '/api/checkout/'.$order->id;
            config(['gymup.paystack.secret_key' => 'sk_live_placeholder']);
            $this->postJson($url)->assertStatus(503);
            config(['gymup.paystack.secret_key' => 'sk_test_placeholder']);
            $this->postJson($url)->assertOk()->assertJsonPath('url', 'https://checkout.paystack.com/mock');
            $this->postJson($url.'/verify')->assertStatus(422);
            $this->assertNull($order->fresh()->test_paid_at);
            $bad = false;
            $this->postJson($url.'/verify')->assertOk();
            $this->postJson($url.'/verify')->assertOk()->assertJsonPath('deduplicated', true);
            $bad = true;
            $this->assertNotNull($order->fresh()->test_paid_at);
            $this->assertSame($type === 'Plans' ? 'Released' : 'Accepted', $order->fresh()->status);
            if ($type !== 'Plans') {
                $this->asMember('ada@gymup.ng');
                $this->postJson('/api/update', ['op' => 'status', 'id' => $order->id, 'status' => 'Ready'])->assertOk();
                $this->asMember();
                $this->postJson('/api/update',['op' => 'status', 'id' => $order->id, 'status' => 'Collected'])->assertOk();
            }
        }
    }
}
