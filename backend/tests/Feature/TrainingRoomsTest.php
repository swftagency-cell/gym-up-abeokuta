<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\ReminderService;
use App\Support\CurrentUser;
use Carbon\CarbonImmutable;
use GuzzleHttp\Handler\MockHandler;
use GuzzleHttp\HandlerStack;
use GuzzleHttp\Middleware;
use GuzzleHttp\Psr7\Response;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Minishlink\WebPush\WebPush;
use Tests\TestCase;

class TrainingRoomsTest extends TestCase
{
    use RefreshDatabase;

    private function createMember($name)
    {
        $email = strtolower($name).'@example.test';
        $this->postJson('/api/auth/register', compact('email') + ['displayName' => $name, 'password' => 'member-password-887', 'isAdultConfirmed' => true])->assertCreated();
        $user = User::whereEmail($email)->firstOrFail();
        $headers = ['Cookie' => 'gymup_session='.CurrentUser::makeCookie($user)->getValue(), 'X-Gym-Profile' => 'user_'.$user->id];
        $this->withHeaders($headers);
        $this->updateHub('member', ['name' => $name, 'role' => 'Member'])->assertOk();

        return [$headers, $this->getJson('/api/feed')->assertOk()->json('me')];
    }

    private function updateHub($op, $values)
    {
        return $this->postJson('/api/update', compact('op') + $values);
    }

    private function link($kind, $id, $on = true)
    {
        return $this->updateHub('link', compact('kind', 'id', 'on'));
    }

    private function room($intent, $id = null, $data = [])
    {
        return $this->updateHub('room', $data + array_filter(compact('intent', 'id')));
    }

    public function test_invites_messages_leaderboard_and_access(): void
    {
        [$host,$a] = $this->createMember('Ada');
        [$guest,$b] = $this->createMember('Ben');
        $this->link('follow', $a)->assertOk();
        [$other,$c] = $this->createMember('Chi');
        $this->withHeaders($host);
        $data = ['targets' => [$c], 'goal' => 3, 'title' => 'Friends'];
        $this->room('create', null, $data)->assertForbidden();
        $data['targets'] = [$b];
        $id = $this->room('create', null, $data)->assertOk()->json('id');
        $this->room('send', $id, ['body' => 'hello'])->assertStatus(409);
        $this->withHeaders($other);
        $this->room('read', $id)->assertNotFound();
        $this->room('accept', $id)->assertNotFound();
        $this->getJson('/api/feed')->assertJsonCount(0, 'partners.rooms');
        $this->withHeaders($guest);
        $this->room('read', $id)->assertForbidden();
        $this->room('accept', $id)->assertOk();
        $this->room('meet', $id)->assertForbidden();
        $this->room('send', $id, ['body' => 'Training at eight'])->assertOk();
        $this->postJson('/api/workouts', ['title' => 'Secret log', 'durationMin' => 20, 'day' => now('Africa/Lagos')->toDateString()])->assertCreated();
        $this->withHeaders($host);
        $people = $this->getJson('/api/feed')->assertDontSee('Training at eight')->json('partners.rooms.0.people');
        $this->assertNull(collect($people)->firstWhere('id', $b)['score']);
        $note = $this->room('read', $id)->assertJsonPath('messages.0.body', 'Training at eight')->json('messages.0.id');
        $this->room('report', $id, ['note' => $note, 'reason' => 'Spam'])->assertOk();
        $this->assertDatabaseHas('moderation_reports', ['target_type' => 'ROOM', 'target_id' => $note]);
        $this->room('meet', $id, ['meeting' => now()->addDays(2)->format('Y-m-d\TH:i')])->assertOk();
        $this->withHeaders($guest);
        $this->room('attend', $id, ['on' => true])->assertOk();
        $this->room('rank', $id, ['on' => true])->assertOk();
        $this->withHeaders($host);
        $people = $this->getJson('/api/feed')->assertDontSee('Secret log')->json('partners.rooms.0.people');
        $this->assertSame(1, collect($people)->firstWhere('id', $b)['score']);
        $this->assertTrue(collect($people)->firstWhere('id', $b)['attending']);
        $this->room('remove', $id, ['member' => $b])->assertOk();
        $this->withHeaders($guest);
        $this->room('read', $id)->assertNotFound();
    }

    public function test_partner_block_stops_both_directions(): void
    {
        [$host,$a] = $this->createMember('Ada');
        [$guest,$b] = $this->createMember('Ben');
        $this->link('follow', $a)->assertOk();
        $this->withHeaders($host);
        $id = $this->room('create', null, ['targets' => [$b], 'pair' => true, 'goal' => 2, 'title' => 'Pair'])->assertOk()->json('id');
        $this->withHeaders($guest);
        $this->room('accept', $id)->assertOk();
        $this->updateHub('boundary', ['intent' => 'block', 'id' => $a])->assertOk();
        $this->room('send', $id, ['body' => 'new'])->assertNotFound();
        $this->withHeaders($host);
        $this->getJson('/api/feed')->assertJsonCount(0, 'partners.rooms');
        $this->room('read', $id)->assertNotFound();
    }

    public function test_reminders_are_opt_in_scheduled_and_session_bound(): void
    {
        $this->createMember('Ada');
        $this->updateHub('reminders', ['intent' => 'test'])->assertUnprocessable();
        $key = $this->updateHub('reminders', ['intent' => 'key'])->assertOk()->json('publicKey');
        $this->assertSame(87, strlen($key));
        $settings = ['training' => '08:00', 'meal' => '22:00', 'zone' => 'Africa/Lagos', 'quiet' => true, 'from' => '21:00', 'to' => '07:00', 'days' => [1]];
        $now = CarbonImmutable::parse('2026-12-28 07:01 UTC');
        $due = fn ($n, $prev) => ReminderService::due($settings, $n, $prev);
        $this->assertSame(['training'], $due($now, $now->timestamp - 120));
        $this->assertSame([], $due($now, $now->timestamp - 20));
        $this->assertSame([], $due($now->addDay(), 0));
        $this->assertSame([], $due($now->addHours(14), 0));
        $data = ['intent' => 'enable', 'settings' => $settings, 'subscription' => ['endpoint' => 'https://example.test/x', 'keys' => ['p256dh' => $key, 'auth' => str_repeat('a', 22)]]];
        $this->updateHub('reminders', $data)->assertUnprocessable();
        $data['subscription']['endpoint'] = 'https://fcm.googleapis.com/fcm/send/test';
        $this->updateHub('reminders', $data)->assertOk();
        $this->assertDatabaseCount('reminder_devices', 1);
        $client = new class extends ReminderService
        {
            public array $requests = [];

            protected function client(array $auth): WebPush
            {
                $stack = HandlerStack::create(new MockHandler([new Response(201)]));
                $stack->push(Middleware::history($this->requests));

                return new WebPush($auth, [], 5, ['handler' => $stack]);
            }
        };
        $at = CarbonImmutable::now('UTC');
        $settings['zone'] = 'UTC';
        $settings['training'] = $at->format('H:i');
        $settings['days'] = [$at->dayOfWeek];
        $settings['meal'] = null;
        $settings['quiet'] = false;
        DB::table('reminder_devices')->update(['settings' => json_encode($settings), 'last_tick' => $at->timestamp - 120]);
        $client->tick();
        $client->tick();
        $this->assertCount(1, $client->requests);
        $this->assertTrue($client->requests[0]['request']->hasHeader('Authorization'));
        $this->app->instance(ReminderService::class, $client);
        $this->updateHub('reminders', ['intent' => 'test'])->assertOk();
        $this->updateHub('reminders', ['intent' => 'test'])->assertOk();
        $this->updateHub('reminders', ['intent' => 'test'])->assertStatus(429);
        $this->assertCount(3, $client->requests);
        $this->postJson('/api/auth/logout')->assertOk();
        $this->assertDatabaseCount('reminder_devices', 0);
    }

    public function test_only_crew_members_see_opted_in_partners(): void
    {
        [$host,$a] = $this->createMember('Ada');
        $id = strtolower((string) Str::ulid());
        DB::table('gyms')->insert(['id' => $id, 'slug' => 'example', 'name' => 'Example', 'area' => 'area', 'address' => 'address', 'manager_name' => 'manager', 'manager_contact' => 'contact', 'opening_hours' => 'hours', 'equipment' => '[]', 'amenities' => '[]', 'cancellation_terms' => 'terms', 'description' => 'gym']);
        $this->room('near', $id, ['on' => true])->assertForbidden();
        DB::table('branch_members')->insert(['gym_id' => $id, 'user_id' => substr($host['X-Gym-Profile'], 5), 'joined' => 1]);
        $this->room('near', $id, ['on' => true])->assertOk();
        [$other] = $this->createMember('Ben');
        $this->getJson('/api/feed')->assertJsonCount(0, 'partners.near');
        DB::table('branch_members')->insert(['gym_id' => $id, 'user_id' => substr($other['X-Gym-Profile'], 5), 'joined' => 1]);
        $this->getJson('/api/feed')->assertJsonPath('partners.near.0.member', $a);
        $this->withHeaders($host);
        $this->updateHub('branch', ['intent' => 'leave', 'gymId' => $id])->assertOk();
        $this->assertDatabaseCount('branch_buddies',0);
    }
}
