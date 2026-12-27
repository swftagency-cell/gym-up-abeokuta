<?php

namespace App\Http\Controllers\Api;

use App\Models\AuditEvent;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class BetaDesk
{
    // Keep member reports out of feeds and return only the fields shown in the desk.
    public function handle(Request $request, User $user, string $action): JsonResponse
    {
        $operator = in_array($action, ['betaInbox', 'betaReply'], true);
        abort_if($operator && $user->role !== 'OPERATOR', 403);
        $query = AuditEvent::where('action', 'BETA_REPORT')->whereNotNull('actor_id');
        if (!$operator) {
            $query->where('actor_id', $user->id);
        }
        if ($action === 'betaSubmit') {
            $fields = $request->validate([
                'topic' => 'required|in:Training,Food,Community,Account,Notifications,Other',
                'message' => 'required|string|min:8|max:600',
                'platform' => 'required|in:iPhone,Android,Web',
            ]);
            abort_if($query->where('target_type','OPEN')->count() >= 5, 422, 'You have five open reports. Wait for a reply or delete an older report.');
            AuditEvent::create(['actor_id'=>$user->id,'action'=>'BETA_REPORT','target_type'=>'OPEN',
                'target_id'=>'gym-up-10','metadata'=>array_intersect_key($fields,array_flip(['topic','message','platform']))]);
        } elseif ($action === 'betaDelete' || $action === 'betaReply') {
            $row = $query->whereKey($request->validate(['ticket'=>'required|ulid'])['ticket'])->lockForUpdate()->firstOrFail();
            if ($action === 'betaDelete') {
                $row->delete();
            } else {
                abort_if($row->target_type !== 'OPEN', 409, 'This report has already been answered.');
                $row->metadata = $row->metadata + $request->validate(['reply'=>'required|string|min:4|max:600']);
                $row->target_type = 'ANSWERED';
                $row->save();
            }
        } else {
            if ($operator) $query->where('target_type','OPEN');
            $items = $query->latest('id')->limit(40)->get()->map(fn($r) =>
                ['ticket'=>$r->id,'sent'=>$r->created_at->toIso8601String()] + $r->metadata);
            return response()->json(['items'=>$items],200,['Cache-Control'=>'private, no-store']);
        }
        return response()->json(['ok'=>true]);
    }
}
