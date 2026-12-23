<?php

namespace App\Http\Controllers\Api;

use App\Models\HubComment;
use App\Models\HubLink;
use App\Models\HubMember;
use App\Models\HubPost;
use App\Models\UserAppState;
use Illuminate\Support\Facades\DB;

trait DiscoveryTools
{
    private const AUDIENCES = ['Everyone', 'New to training', 'Beginner', 'Intermediate', 'Advanced', 'Competitive'];

    // Return only an opted-in tier for public display. Never expose a member's
    // workout count, calendar, experience preference or private log in the feed.
    private function sharedRanks($privateMembers): array
    {
        $date = DB::getDriverName() === 'pgsql'
            ? "date(w.performed_at + interval '1 hour')" : "date(w.performed_at, '+1 hour')";
        $days = DB::table('hub_members as m')
            ->join('hub_links as l', 'l.owner', '=', 'm.id')->where('l.kind', 'showRank')
            ->leftJoin('workout_sessions as w', 'm.user_id', '=', 'w.user_id')
            ->whereNotIn('m.id', $privateMembers)->groupBy('m.id')
            ->selectRaw("m.id, count(distinct $date) as total")->get();
        $tiers = [];
        foreach ($days as $day) {
            $tiers[$day->id] = count(array_filter([0, 3, 10, 25, 50, 100, 200, 365], fn ($n) => $day->total >= $n));
        }

        return $tiers;
    }

    private function assertVisibleMember(string $owner, string $viewer): void
    {
        if ($viewer === $owner) {
            return;
        }
        abort_if($this->blockedMembers($viewer)->contains($owner), 404);
        $member = HubMember::findOrFail($owner);
        abort_if(UserAppState::where('user_id', $member->user_id)->where('state_json->profileHidden', true)->exists(), 404);
        abort_if(HubLink::where(['owner' => $viewer, 'kind' => 'mute', 'target' => $owner])->exists(), 404);
    }

    private function visiblePost(string $id, string $viewer): HubPost
    {
        $post = HubPost::where('is_hidden', false)->findOrFail($id);
        $this->assertVisibleMember($post->owner, $viewer);
        abort_if(HubLink::where(['owner' => $viewer, 'target' => $id, 'kind' => 'hide'])->exists(), 404);

        return $post;
    }

    // hub_links stores directed edges. For the parent kind the source is a
    // comment ID, for audience it is a post ID. Neither is a member preference.
    private function addComment(array $input, HubMember $member): HubComment
    {
        return DB::transaction(function () use ($input, $member) {
            $this->visiblePost($input['id'], $member->id);
            if (! empty($input['parent'])) {
                $parent = $this->readableComments($member->id, $this->excludedMembers($member->id))->where('post_id', $input['id'])->lockForUpdate()->findOrFail($input['parent']);
                $this->assertVisibleMember($parent->owner, $member->id);
            }
            $comment = HubComment::create(['post_id' => $input['id'], 'owner' => $member->id, 'body' => trim($input['body'])]);
            if (isset($parent)) {
                HubLink::create(['kind' => 'parent', 'owner' => $comment->id, 'target' => $parent->id]);
            }

            return $comment;
        });
    }

    public static function clearDiscussion($commentIds): void
    {
        HubLink::whereIn('kind', ['parent', 'clap', 'hide'])->whereIn('target', $commentIds)->delete();
        HubLink::where('kind', 'parent')->whereIn('owner', $commentIds)->delete();
    }
}
