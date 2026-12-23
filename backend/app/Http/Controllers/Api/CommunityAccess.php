<?php

namespace App\Http\Controllers\Api;

use App\Models\HubComment;
use App\Models\HubLink;
use App\Models\HubMember;
use App\Models\HubPost;
use App\Models\ModerationReport;
use App\Support\CurrentUser;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

trait CommunityAccess
{
    private function blockedMembers($viewer)
    {
        if (! $viewer) {
            return collect();
        }

        return HubLink::where('kind', 'block')->where(fn ($q) => $q->where('owner', $viewer)->orWhere('target', $viewer))
            ->get()->map(fn ($l) => $l->owner === $viewer ? $l->target : $l->owner)->unique()->values();
    }

    private function excludedMembers($viewer)
    {
        $private = HubMember::whereIn('user_id', DB::table('user_app_states')->where('state_json->profileHidden', true)->select('user_id'))
            ->when($viewer, fn ($q) => $q->where('id', '!=', $viewer))->pluck('id');

        return $private->merge($this->blockedMembers($viewer))->unique()->values();
    }

    private function readableComments($viewer, $excluded)
    {
        return HubComment::whereNotIn('owner', $excluded)
            ->whereNotIn('id', ModerationReport::where(['target_type' => 'COMMENT', 'status' => 'RESOLVED'])->select('target_id'))
            ->when($viewer, fn ($q) => $q->whereNotIn('owner', HubLink::where(['kind' => 'mute', 'owner' => $viewer])->select('target'))
                ->whereNotIn('id', HubLink::where(['kind' => 'hide', 'owner' => $viewer])->select('target')));
    }

    private function commentCards($comments, $viewer, $excluded)
    {
        $ids = $comments->modelKeys();
        $parents = HubLink::where('kind', 'parent')->whereIn('owner', $ids)->pluck('target', 'owner');
        $authors = $this->readableComments($viewer, $excluded)->whereIn('id', $parents->values())->pluck('owner', 'id');
        $claps = HubLink::where('kind', 'clap')->whereIn('target', $ids)->whereNotIn('owner', $excluded)
            ->selectRaw('target,count(*) as total')->groupBy('target')->pluck('total', 'target');

        return $comments->map(function ($c) use ($parents, $authors, $claps) {
            $parent = $parents[$c->id] ?? null;

            return ['id' => $c->id, 'post' => $c->post_id, 'owner' => $c->owner, 'body' => $c->body,
                'created' => $c->created_at?->getTimestampMs(), 'parent' => isset($authors[$parent]) ? $parent : null,
                'replyTo' => $authors[$parent] ?? null, 'claps' => (int) ($claps[$c->id] ?? 0)];
        })->values()->all();
    }

    public function discussion(Request $request)
    {
        $input = $request->validate(['post' => 'required|string|max:40', 'before' => 'nullable|ulid', 'focus' => 'nullable|ulid']);
        $user = CurrentUser::resolveExplicit($request);
        $viewer = $user ? HubMember::where('user_id', $user->id)->value('id') : null;
        $excluded = $this->excludedMembers($viewer);
        $post = HubPost::whereNotIn('owner', $excluded)->where('is_hidden', false)->findOrFail($input['post']);
        if ($viewer) {
            $this->visiblePost($post->id, $viewer);
        }
        $rows = $this->readableComments($viewer, $excluded)->where('post_id', $post->id)
            ->when($input['before'] ?? null, fn ($q, $id) => $q->where('id', '<', $id))
            ->orderByDesc('id')->limit(41)->get();
        $more = $rows->count() > 40;
        $rows = $rows->take(40)->reverse();
        $focus = null;
        if (! empty($input['focus'])) {
            $match = $this->readableComments($viewer, $excluded)->where('post_id', $post->id)->where('id', $input['focus'])->get();
            $focus = $this->commentCards($match, $viewer, $excluded)[0] ?? null;
        }

        return response()->json(['focus' => $focus, 'comments' => $this->commentCards($rows, $viewer, $excluded),
            'before' => $more ? $rows->first()->id : null], 200, ['Cache-Control' => 'private, no-store']);
    }

    private function boundaries($request, $me)
    {
        $data = $request->validate(['id' => 'required|string|max:40', 'intent' => 'required|in:block,unblock,removeFollower']);
        $id = $data['id'];
        abort_if($id === $me, 422);
        $pair = ['owner' => $me, 'target' => $id];

        return DB::transaction(function () use ($pair, $id, $me, $data) {
            $reverse = ['owner' => $id, 'target' => $me];
            if ($data['intent'] === 'unblock') {
                HubLink::where($pair + ['kind' => 'block'])->delete();
            } else {
                HubMember::whereIn('id', [$me, $id])->orderBy('id')->lockForUpdate()->get();
                HubMember::findOrFail($id);
                HubLink::where($reverse + ['kind' => 'follow'])->delete();
                if ($data['intent'] === 'block') {
                    HubLink::where($pair + ['kind' => 'follow'])->delete();
                    HubLink::firstOrCreate($pair + ['kind' => 'block']);
                }
            }

            return response()->json(['ok' => true]);
        });
    }

    private function routineRef($v, $me)
    {
        if (empty($v['routine'])) {
            return null;
        }
        [$id,$version,$index] = explode(':', $v['routine']);
        $row = DB::table('training_programmes')->where(['id' => $id, 'owner' => $me, 'version' => $version])->whereNotNull('published')->first();
        abort_unless($row && isset(json_decode($row->published,true)['days'][(int) $index]),422,'Choose a session from your published programme.');

        return $v['routine'];
    }
}
