<?php

namespace Tests\Feature;

use App\Models\User;
use App\Support\CurrentUser;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OfflineSessionTest extends TestCase
{
    use RefreshDatabase;

    public function test_offline_reopening_requires_a_remembered_session(): void
    {
        $this->seed();
        $this->getJson('/api/feed')->assertOk()->assertJsonPath('sessionUntil', null)
            ->assertJsonPath('remembered', false);

        $user = User::whereEmail('ada@gymup.ng')->firstOrFail();
        foreach ([false, true] as $remember) {
            $cookie = CurrentUser::makeCookie($user, $remember);
            $feed = $this->getJson('/api/feed', ['Cookie'=>'gymup_session='.$cookie->getValue()])
                ->assertOk()->assertJsonPath('remembered', $remember);
            $this->assertGreaterThan(time(), $feed->json('sessionUntil'));
            if ($remember) {
                $this->assertSame($cookie->getExpiresTime(), $feed->json('sessionUntil'));
            }
        }
    }
}
