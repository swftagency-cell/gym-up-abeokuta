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

    public function test_discovery_keeps_gym_location_and_price_truthful(): void
    {
        $gym = \App\Models\Gym::firstOrFail();
        $gym->update(['locality'=>'Lekki, Lagos', 'area'=>'Lekki']);
        $gym->plans()->update(['is_active'=>false]);
        $get = fn () => collect($this->getJson('/api/feed')->assertOk()->json('gyms'))->firstWhere('id', $gym->id);
        $this->assertSame('Lekki, Lagos', $get()['locality']);
        $this->assertNull($get()['price']);
        $gym->plans()->create(['name'=>'Day pass','duration_days'=>1,'price_kobo'=>150000,'is_active'=>true]);
        $this->assertSame(1500, $get()['price']);
        $this->assertSame(1, $get()['passDays']);
    }

    public function test_location_survives_edits_and_digital_plans_clear_fulfilment(): void
    {
        $this->asMember();
        $listing = ['op'=>'item','title'=>'Training bands','category'=>'Accessories','price'=>1000,
            'description'=>'Complete band set','terms'=>'Meet at studio','stock'=>3];
        $id = $this->postJson('/api/update', $listing + ['pickupArea'=>'Yaba, Lagos', 'shipsNationwide'=>true])->assertOk()->json('id');
        $listing['id'] = $id;
        $this->postJson('/api/update', $listing)->assertOk();
        $get = fn () => collect($this->getJson('/api/feed')->assertOk()->json('items'))->firstWhere('id', $id);
        $this->assertSame('Yaba, Lagos', $get()['pickupArea']);
        $this->assertTrue($get()['shipsNationwide']);
        $this->postJson('/api/update', $listing + ['pickupArea'=>str_repeat('x',121)])->assertUnprocessable();
        $listing['category'] = 'Plans';
        $this->postJson('/api/update', $listing)->assertOk();
        $this->assertNull($get()['pickupArea']);
        $this->assertFalse($get()['shipsNationwide']);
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

    public function test_completed_sets_are_private_and_round_trip_on_retry(): void
    {
        $this->asMember();
        $sets = [
            ['exercise' => 'Bench press', 'kg' => 25.5, 'reps' => 10],
            ['exercise' => 'Bench press', 'kg' => 30, 'reps' => 8],
            ['exercise' => 'Easy jog', 'seconds' => 80],
        ];
        $body = ['title' => 'Session', 'durationMin' => 23, 'setLog' => $sets, 'clientIdempotencyKey' => 'retry-sets'];
        $id = $this->postJson('/api/workouts', $body)->assertCreated()->assertJsonPath('workout.setLog', $sets)->json('workout.id');
        $this->postJson('/api/workouts', $body)->assertJsonPath('deduplicated', true);
        $rows = collect($this->getJson('/api/feed')->json('savedState.workouts'))->where('serverId', $id);
        $this->assertCount(1, $rows);
        $this->assertSame($sets, $rows->first()['setLog']);
        $this->asMember('ada@gymup.ng');
        $this->getJson('/api/workouts')->assertOk()->assertJsonMissing(['id' => $id]);
        $this->getJson('/api/feed')->assertOk()->assertJsonMissing(['serverId' => $id]);
    }

    public function test_invalid_set_rows_are_rejected(): void
    {
        $this->asMember();
        foreach ([[], ['kg' => -1, 'reps' => 2], ['seconds' => 0], ['reps' => 2.5],
            ['seconds' => 3, 'reps' => 4], ['seconds' => 4, 'kg' => 20], ['reps' => 1, 'extra' => 'no']] as $row) {
            $this->postJson('/api/workouts', ['title' => 'Session', 'durationMin' => 1,
                'setLog' => [['exercise' => 'Squat'] + $row]])->assertUnprocessable();
        }
    }

    public function test_community_follows_are_persistent_and_mutes_are_private(): void
    {
        $this->asMember();
        $link = ['op' => 'link', 'kind' => 'follow', 'id' => 'ada', 'on' => true];
        $this->postJson('/api/update', array_replace($link, ['id' => 'femi']))->assertUnprocessable();
        $this->postJson('/api/update', array_replace($link, ['id' => 'unknown']))->assertNotFound();
        $this->postJson('/api/update', $link)->assertOk();
        $this->postJson('/api/update', $link)->assertOk();
        $this->postJson('/api/update', array_replace($link, ['kind' => 'mute', 'id' => 'wale']))->assertOk();
        $this->assertSame(1, \App\Models\HubLink::where(['owner'=>'femi','target'=>'ada','kind'=>'follow'])->count());
        $this->asMember('ada@gymup.ng');
        $this->postJson('/api/update', ['op'=>'member','role'=>'Coach','name'=>'Ada Okafor','specialty'=>'Strength'])->assertOk();
        $feed = $this->getJson('/api/feed')->assertOk()->json();
        $ada = collect($feed['members'])->firstWhere('id', 'ada');
        $this->assertSame('Strength', $ada['specialty']);
        $this->assertGreaterThan(0, $ada['followers']);
        $this->assertTrue(collect($feed['links'])->contains(fn ($l) => $l['owner']==='femi' && $l['kind']==='follow'));
        $this->assertFalse(collect($feed['links'])->contains('kind','mute'));
        $this->asMember();
        $this->postJson('/api/update', array_replace($link, ['on' => false]))->assertOk();
        $this->assertDatabaseMissing('hub_links',['owner'=>'femi','target'=>'ada','kind'=>'follow']);
    }

    public function test_public_progress_requires_a_matching_private_workout_and_only_shares_summary(): void
    {
        $this->asMember();
        $id = $this->postJson('/api/workouts', ['title'=>'Pull day','durationMin'=>34,'note'=>'Private workout',
            'setLog'=>[['exercise'=>'Bench press','kg'=>80,'reps'=>5]]])->assertCreated()->json('workout.id');
        $summary = ['title'=>'Pull day','minutes'=>34,'category'=>'Strength'];
        $body = ['op'=>'post','body'=>'New best!','workoutId'=>$id,'progressPreview'=>$summary];
        $this->postJson('/api/update', array_replace_recursive($body, ['progressPreview'=>['minutes'=>4]]))->assertUnprocessable();
        $this->asMember('ada@gymup.ng');
        $this->postJson('/api/update', $body)->assertNotFound();
        $this->asMember();
        $post = $this->postJson('/api/update', $body)->assertOk()->json('id');
        $this->asMember('ada@gymup.ng');
        $this->postJson('/api/update',['op'=>'link','id'=>$post,'kind'=>'heart','on'=>true])->assertOk();
        $this->postJson('/api/update',['op'=>'reply','id'=>$post,'body'=>'Keep going!'])->assertOk();
        $data = $this->getJson('/api/feed')->assertOk()->json();
        $shared = collect($data['posts'])->firstWhere('id',$post);
        $this->assertEquals(['kind'=>'workout']+$summary, $shared['progress']);
        $this->assertSame(1, $shared['hearts']);
        $this->assertStringNotContainsString($id,json_encode($data));
        $this->assertStringNotContainsString('Private workout',json_encode($data));
        $this->postJson('/api/update',['op'=>'delete','id'=>$post])->assertForbidden();
        $this->asMember();
        $this->postJson('/api/update',['op'=>'delete','id'=>$post])->assertOk();
        $this->assertDatabaseMissing('hub_comments',['post_id'=>$post]);
        $this->assertDatabaseMissing('hub_links',['target'=>$post]);
    }

    public function test_weekly_share_requires_review_of_current_totals(): void
    {
        $account = $this->asMember();
        $this->postJson('/api/workouts',['title'=>'Run','durationMin'=>25])->assertCreated();
        $body = ['op'=>'post','body'=>'My week','weekPreview'=>['sessions'=>0,'minutes'=>0]];
        $this->postJson('/api/update',$body)->assertUnprocessable();
        $recent = $account->workouts()->where('performed_at','>=',\App\Support\Lagos::dayBounds()['start']->subDays(6))->get();
        $body['weekPreview'] = ['sessions'=>$recent->count(),'minutes'=>$recent->sum('duration_min')];
        $id = $this->postJson('/api/update',$body)->assertOk()->json('id');
        $this->assertEquals(['kind'=>'week']+$body['weekPreview'], \App\Models\HubPost::find($id)->progress);
    }
}
