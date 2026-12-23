<?php

namespace Tests\Feature;

use App\Models\HubComment;
use App\Models\HubPost;
use App\Models\User;
use App\Support\CurrentUser;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class DiscoveryTest extends TestCase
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

    public function test_badges_count_distinct_training_days_and_require_consent(): void
    {
        [$ada,$owner] = $this->createMember('Ada');
        foreach ([0, 0, 1, 2] as $i => $offset) {
            $this->postJson('/api/workouts', ['title' => 'Flow '.$i, 'durationMin' => 25, 'day' => now()->subDays($offset)->toDateString()])->assertSuccessful();
        }
        [$sam] = $this->createMember('Sam');
        $this->getJson('/api/feed')->assertJsonFragment(['name' => 'Ada', 'rank' => null]);
        $this->link('showRank', $owner)->assertForbidden();
        $this->withHeaders($ada);
        $this->link('showRank', $owner)->assertOk();
        $this->getJson('/api/feed')->assertJsonPath('showRank', true);
        $this->withHeaders($sam);
        $this->getJson('/api/feed')->assertJsonPath('showRank', false)->assertJsonFragment(['name' => 'Ada', 'rank' => 2]);
        $this->withHeaders($ada);
        $this->link('showRank', $owner, false)->assertOk();
        $this->getJson('/api/feed')->assertJsonFragment(['name' => 'Ada', 'rank' => null]);
    }

    public function test_replies_bookmarks_reactions_and_privacy_across_accounts(): void
    {
        [$ada,$owner] = $this->createMember('Ada');
        $id = $this->updateHub('post', ['body' => 'Test walk', 'audience' => 'Beginner'])->assertOk()->json('id');
        $parent = $this->updateHub('reply', compact('id') + ['body' => 'Walk with me'])->assertOk()->json('id');
        [$sam,$viewer] = $this->createMember('Sam');
        $second = $this->updateHub('post', ['body' => 'Another post'])->assertOk()->json('id');
        $this->updateHub('reply', ['id' => $second, 'parent' => $parent, 'body' => 'Mismatch'])->assertNotFound();
        $child = $this->updateHub('reply', compact('id', 'parent') + ['body' => 'Yes'])->assertOk()->json('id');
        $this->link('clap', $parent)->assertOk();
        $this->link('clap', $parent)->assertOk();
        $this->link('bookmark', $id)->assertOk();
        $this->getJson('/api/feed')->assertJsonFragment(['audience' => 'Beginner', 'id' => $id])
            ->assertJsonFragment(['kind' => 'bookmark', 'target' => $id])->assertJsonFragment(['commentCount' => 2]);
        $this->getJson('/api/discussion?post='.$id)->assertOk()
            ->assertJsonFragment(['parent' => $parent, 'id' => $child])->assertJsonFragment(['id' => $parent, 'claps' => 1]);
        $this->withHeaders($ada);
        $this->getJson('/api/feed')->assertJsonMissing(['kind' => 'bookmark']);
        $this->updateHub('control', ['intent' => 'privacy', 'private' => true])->assertOk();
        $this->withHeaders($sam);
        $this->getJson('/api/feed?post='.$id)->assertJsonMissing(['body' => 'Test walk'])->assertJsonMissing(['body' => 'Walk with me']);
        $this->link('heart', $id)->assertNotFound();
        $this->updateHub('reply', compact('id') + ['body' => 'Hidden'])->assertNotFound();
        $this->withHeaders($ada);
        $this->updateHub('delete', compact('id'))->assertOk();
        foreach ([$id, $child, $parent] as $key) {
            $this->assertDatabaseMissing('hub_links', ['owner' => $key]);
            $this->assertDatabaseMissing('hub_links', ['target' => $key]);
        }
    }

    public function test_older_bookmarks_and_direct_links_survive_feed_limit(): void
    {
        [$ada,$owner] = $this->createMember('Ada');
        $id = $this->updateHub('post', ['body' => 'Original'])->assertOk()->json('id');
        for ($i = 0; $i < 82; $i++) {
            HubPost::create(['id' => strtolower((string) Str::ulid()), 'owner' => $owner, 'body' => 'More']);
        }
        $this->createMember('Sam');
        $this->getJson('/api/feed')->assertJsonMissing(['body' => 'Original']);
        $this->getJson('/api/feed?post='.$id)->assertJsonFragment(['body' => 'Original']);
        $this->link('bookmark', $id)->assertOk();
        $this->getJson('/api/feed')->assertJsonFragment(['body' => 'Original']);
        $this->link('bookmark', $id, false)->assertOk();
        $this->getJson('/api/feed')->assertJsonMissing(['body' => 'Original']);
    }

    public function test_block_is_mutual_removes_follows_and_rejects_interaction(): void
    {
        [$a,$ada] = $this->createMember('Ada');
        $id = $this->updateHub('post', ['body' => 'Shared'])->json('id');
        [$s,$sam] = $this->createMember('Sam');
        $this->link('follow', $ada)->assertOk();
        $this->withHeaders($a);
        $this->link('follow', $sam)->assertOk();
        $this->updateHub('boundary', ['intent' => 'removeFollower', 'id' => $sam])->assertOk();
        $this->assertDatabaseMissing('hub_links', ['kind' => 'follow', 'owner' => $sam]);
        $this->updateHub('boundary', ['intent' => 'block', 'id' => $sam])->assertOk();
        $this->getJson('/api/feed')->assertJsonPath('blocked.0.id', $sam)->assertJsonCount(1, 'members');
        $this->withHeaders($s);
        $this->getJson('/api/feed?post='.$id)->assertJsonMissing(['body' => 'Shared'])->assertJsonCount(1, 'members');
        $this->getJson('/api/discussion?post='.$id)->assertNotFound();
        $this->link('follow', $ada)->assertNotFound();
        $this->link('heart', $id)->assertNotFound();
        $this->updateHub('reply', compact('id') + ['body' => 'Hi'])->assertNotFound();
        $this->withHeaders($a);
        $this->updateHub('boundary', ['intent' => 'unblock', 'id' => $sam])->assertOk();
        $this->getJson('/api/feed')->assertJsonCount(2, 'members')->assertJsonMissing(['kind' => 'follow']);
    }

    public function test_report_review_hides_comment_and_keeps_history(): void
    {
        [$a,$ada] = $this->createMember('Ada');
        $id = $this->updateHub('post', ['body' => 'My post'])->json('id');
        $cid = $this->updateHub('reply', compact('id') + ['body' => 'Reported text'])->json('id');
        [$s] = $this->createMember('Sam');
        $report = $this->updateHub('flag', ['id' => $cid, 'reason' => 'Spam'])->assertOk()->json('id');
        $this->getJson('/api/discussion?post='.$id)->assertJsonCount(0, 'comments');
        $this->updateHub('resolve_report', ['id' => $report, 'hide' => true])->assertForbidden();
        $this->createMember('Admin');
        User::whereEmail('admin@example.test')->update(['role' => 'OPERATOR']);
        $this->getJson('/api/feed')->assertJsonFragment(['preview' => 'Reported text']);
        $this->updateHub('resolve_report', ['id' => $report, 'hide' => true])->assertOk();
        $this->getJson('/api/feed')->assertJsonFragment(['target_type' => 'COMMENT', 'status' => 'RESOLVED']);
        $this->withHeaders($a);
        $this->getJson('/api/discussion?post='.$id)->assertJsonCount(0, 'comments');
        $this->updateHub('reply', ['id' => $id, 'body' => 'reply', 'parent' => $cid])->assertNotFound();
    }

    public function test_discussion_cursor_and_reply_inbox_are_independent_of_other_traffic(): void
    {
        [$a,$owner] = $this->createMember('Ada');
        $id = $this->updateHub('post', ['body' => 'Quiet post'])->json('id');
        $other = $this->updateHub('post', ['body' => 'Busy post'])->json('id');
        [$s] = $this->createMember('Sam');
        $parent = $this->updateHub('reply', compact('id') + ['body' => 'Question'])->json('id');
        $this->withHeaders($a);
        $this->updateHub('reply', compact('id', 'parent') + ['body' => 'Answer'])->assertOk();
        $rows = [];
        for ($i = 0; $i < 1005; $i++) {
            $rows[] = ['id' => (string) Str::ulid(), 'post_id' => $other, 'owner' => $owner, 'body' => 'Message '.$i, 'created_at' => now(), 'updated_at' => now()];
        }
        foreach (array_chunk($rows, 100) as $chunk) {
            HubComment::insert($chunk);
        }
        $this->withHeaders($s);
        $this->getJson('/api/feed')->assertJsonFragment(['commentCount' => 1005])->assertJsonFragment(['body' => 'Answer']);
        $this->getJson('/api/discussion?post='.$id)->assertJsonCount(2, 'comments');
        $url = '/api/discussion?post='.$other;
        $this->getJson($url.'&focus='.$rows[0]['id'])->assertJsonPath('focus.body', 'Message 0');
        $this->getJson($url.'&focus='.$parent)->assertJsonPath('focus', null);
        $page = $this->getJson($url)->assertOk()->assertJsonCount(40, 'comments')->json();
        $second = $this->getJson($url.'&before='.$page['before'])->assertOk()->assertJsonCount(40, 'comments')->json();
        $this->assertEmpty(array_intersect(array_column($page['comments'],'id'),array_column($second['comments'],'id')));
    }
}
