<?php

namespace Tests\Feature;

use App\Models\User;
use App\Support\CurrentUser;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class CreatorCirclesTest extends TestCase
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

    private function change($intent, $data = [])
    {
        return $this->updateHub('circle', compact('intent') + $data);
    }

    private function launch($extra = [])
    {
        return $this->change('create', $extra + ['title' => 'Steady', 'duration' => 7, 'goal' => 3]);
    }

    public function test_creator_review_is_operator_only_and_stats_are_private(): void
    {
        [$ada,$owner] = $this->createMember('Ana');
        $credentials = 'Strength';
        $this->change('page', compact('credentials') + ['apply' => true, 'social' => 'ana'])->assertOk();
        $this->change('approve', ['id' => $owner, 'credentials' => $credentials])->assertForbidden();
        $this->change('page', ['social' => 'https://bad.test'])->assertUnprocessable();
        $this->change('page', ['image' => 'not an image'])->assertUnprocessable();
        [$other] = $this->createMember('Ben');
        foreach ([1, 2] as $n) {
            $this->change('visit', ['id' => $owner])->assertOk();
        }
        $data = $this->getJson('/api/feed')->assertOk()->json('creatorData');
        $this->assertEmpty($data['visits']);
        $this->assertArrayNotHasKey('review', $data);
        $this->assertFalse($data['pages'][0]['verified']);
        $this->withHeaders($ada);
        $this->assertEquals(1, array_sum($this->getJson('/api/feed')->json('creatorData.visits')));
        User::whereEmail('ben@example.test')->update(['role' => 'OPERATOR']);
        $this->withHeaders($other);
        $this->change('approve', ['id' => $owner, 'credentials' => 'stale'])->assertStatus(409);
        $this->change('approve', ['id' => $owner, 'credentials' => $credentials])->assertOk();
        $this->getJson('/api/feed')->assertJsonPath('creatorData.pages.0.verified', true);
        $this->withHeaders($ada);
        $this->change('page', ['credentials' => 'different'])->assertOk();
        $this->getJson('/api/feed')->assertJsonPath('creatorData.pages.0.verified', false);
    }

    public function test_private_invite_requires_follower_and_respects_blocks(): void
    {
        [$host,$id] = $this->createMember('Ana');
        [$friend,$partner] = $this->createMember('Ben');
        $this->withHeaders($host);
        $this->launch(compact('partner'))->assertForbidden();
        $this->withHeaders($friend);
        $this->link('follow', $id)->assertOk();
        $this->withHeaders($host);
        $key = $this->launch(compact('partner'))->assertOk()->json('id');
        $this->createMember('Cal');
        $this->getJson('/api/feed')->assertJsonCount(0, 'circles');
        $this->change('join', ['id' => $key])->assertNotFound();
        $this->change('close', ['id' => $key])->assertForbidden();
        $this->withHeaders($friend);
        $this->change('join', ['id' => $key])->assertOk();
        $this->getJson('/api/feed')->assertJsonPath('circles.0.count', 2);
        $this->updateHub('boundary', ['intent' => 'block', 'id' => $id])->assertOk();
        $this->getJson('/api/feed')->assertJsonCount(0, 'circles');
        $this->withHeaders($host);
        $this->getJson('/api/feed')->assertJsonCount(0, 'circles');
    }

    public function test_scores_are_distinct_opt_in_and_time_bounded(): void
    {
        [$host] = $this->createMember('Ana');
        $this->launch(['goal' => 8])->assertUnprocessable();
        $this->launch(['gym' => strtolower((string) Str::ulid())])->assertForbidden();
        $id = $this->launch()->assertOk()->json('id');
        $this->createMember('Ben');
        $this->change('rank', compact('id') + ['ranked' => true])->assertForbidden();
        foreach ([1, 2] as $n) {
            $this->change('join', compact('id'))->assertOk();
        }
        foreach ([0, 0, 1] as $n) {
            $this->postJson('/api/workouts', ['title' => 'Secret log', 'durationMin' => 12, 'day' => now('Africa/Lagos')->subDays($n)->toDateString()])->assertCreated();
        }
        $this->getJson('/api/feed')->assertJsonPath('circles.0.mine.score', 1)->assertJsonCount(0, 'circles.0.board');
        $this->change('rank', compact('id') + ['ranked' => true])->assertOk();
        $this->withHeaders($host);
        $this->getJson('/api/feed')->assertJsonPath('circles.0.board.0.score', 1)->assertJsonMissing(['title' => 'Secret log']);
        $this->travel(8)->days();
        $this->change('join', compact('id'))->assertStatus(409);
        $this->change('close', compact('id'))->assertOk();
        $this->getJson('/api/feed')->assertJsonCount(0, 'circles');
    }

    public function test_video_upload_is_reviewed_bounded_and_private(): void
    {
        [$host,$owner] = $this->createMember('Ana');
        $this->change('page', ['credentials' => 'Gym training', 'apply' => true])->assertOk();
        $clip = ['exercise' => 'Bench press', 'clip' => base64_encode(file_get_contents(base_path('../chatgpt-ui/demos/ankle.mp4')))];
        $this->change('clip', $clip)->assertForbidden();
        DB::table('creator_pages')->where('owner', $owner)->update(['status' => 'approved']);
        $this->change('clip', ['clip' => 'invalid'] + $clip)->assertUnprocessable();
        $this->change('clip', $clip)->assertOk();
        $id = $this->getJson('/api/feed')->json('creatorData.clips.0.id');
        $this->createMember('Ben');
        $this->get('/api/coach-clip/'.$id, ['Range' => 'bytes=0-12'])->assertStatus(206);
        $this->updateHub('boundary', ['intent' => 'block', 'id' => $owner])->assertOk();
        $this->get('/api/coach-clip/'.$id)->assertNotFound();
        $this->withHeaders($host);
        $this->change('removeClip',['exercise' => 'Bench press'])->assertOk();
        $this->get('/api/coach-clip/'.$id)->assertNotFound();
    }
}
