<?php

namespace App\Http\Controllers\Api;

use App\Models\HubItem;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

trait StudioDesk
{
    private function studioDesk($request, $user, $member)
    {
        abort_unless($request->isJson() && $request->header('X-Gym-Profile') === 'user_'.$user->id, 403);
        $intent = $request->input('intent');
        $headers = ['Cache-Control'=>'private, no-store'];
        $today = now('Africa/Lagos')->startOfDay();
        if ($intent === 'signals') {
            abort_unless($user->role === 'OPERATOR', 403);
            $rows = DB::table('beta_counters')->where('day','>=',$today->copy()->subDays(6)->toDateString())
                ->selectRaw('platform, metric, sum(total) as total')->groupBy('platform','metric')->get();
            return response()->json(['signals'=>$rows],200,$headers);
        }
        if ($intent === 'signal') {
            $values = $request->validate([
                'platform'=>'required|in:Web,Android,iPhone',
                'metric'=>['required',Rule::in(['ready','slow','train','food','discover','shop','progress','script','promise','media','service'])],
            ]);
            $key = 'signals:'.$user->id;
            abort_if(RateLimiter::tooManyAttempts($key,30),429);
            RateLimiter::hit($key,60);
            // Only day-level aggregate counts. No raw event, user key, traces, URLs or message text.
            DB::statement('INSERT INTO beta_counters(day,platform,metric,total) VALUES(?,?,?,1)
                ON CONFLICT(day,platform,metric) DO UPDATE SET total=beta_counters.total+1',
                [$today->toDateString(),$values['platform'],$values['metric']]);
            DB::table('beta_counters')->where('day','<',$today->copy()->subDays(27)->toDateString())->delete();
            return response()->json(['ok'=>true]);
        }
        if ($intent === 'attendance') {
            $id = $request->validate(['id'=>'required|string|max:40'])['id'];
            abort_unless($this->managedBranches($user)->containsStrict($id),403);
            $start = $today->copy()->subDays(55)->toDateString();
            $visits = DB::table('branch_visits')->where('gym_id',$id)->whereBetween('day',[$start,$today->toDateString()]);
            $days = (clone $visits)->selectRaw('day,count(*) as total')->groupBy('day')->pluck('total','day');
            $periods = [];
            foreach ([7,28] as $length) {
                $people = (clone $visits)->where('day','>=',$today->copy()->subDays($length-1)->toDateString())
                    ->selectRaw('user_id,count(*) as times')->groupBy('user_id');
                $periods[$length] = DB::query()->fromSub($people,'counts')
                    ->selectRaw('count(*) as visitors,count(case when times>1 then 1 end) as repeaters')->first();
            }
            return response()->json(['end'=>$today->toDateString(),'days'=>$days,'periods'=>$periods],200,$headers);
        }
        abort_unless($member,403,'Create your community profile first.');
        $me = $member->id;
        if ($intent === 'insights') {
            $events = DB::table('creator_events')->where('owner',$me)
                ->whereBetween('day',[$today->copy()->subDays(55)->toDateString(),$today->toDateString()])
                ->selectRaw('subject,day,count(*) as total')->groupBy('subject','day')->get();
            return response()->json(['end'=>$today->toDateString(),'events'=>$events],200,$headers);
        }
        $blocked = $this->excludedMembers($me);
        $mine = DB::table('listing_questions as q')->where(fn($q)=>$q->where('q.seller',$me)->orWhere('q.buyer',$me))
            ->whereNotIn('q.buyer',$blocked)->whereNotIn('q.seller',$blocked);
        if ($intent === 'questions') {
            $v = $request->validate(['box'=>'required|in:received,sent','before'=>'nullable|ulid','open'=>'sometimes|boolean']);
            $rows = $mine->join('hub_items as i','i.id','=','q.listing')
                ->where($v['box']==='sent'?'q.buyer':'q.seller',$me)
                ->when($v['open']??false,fn($q)=>$q->whereNull('q.answer'))
                ->when($v['before']??null,fn($q,$id)=>$q->where('q.id','<',$id))
                ->orderByDesc('q.id')->limit(21)->get(['q.id','q.buyer','q.seller','q.question','q.answer','q.sent','i.title']);
            return response()->json(['rows'=>$rows->take(20)->values(),'more'=>$rows->count()>20],200,$headers);
        }
        $v = $request->validate(['id'=>'required|string|max:40','body'=>'required_if:intent,ask,answer|string|min:3|max:400']);
        $key = 'studio:'.$user->id;
        abort_if(RateLimiter::tooManyAttempts($key,20),429);
        RateLimiter::hit($key,60);
        return DB::transaction(function () use ($intent,$request,$v,$me,$mine,$blocked) {
            if (in_array($intent,['answer','removeQuestion'],true)) {
                $row = $mine->where('q.id',$v['id'])->lockForUpdate()->first();
                abort_unless($row,404);
                $record = DB::table('listing_questions')->where('id',$row->id);
                if ($intent === 'removeQuestion') {
                    abort_unless($row->buyer===$me,403);
                    $record->delete();
                } else {
                    abort_unless($row->seller===$me,403);
                    abort_if($row->answer!==null,409,'Already answered. Refresh your inbox.');
                    $record->update(['answer'=>$v['body'],'answered'=>now()]);
                }
            } elseif ($intent === 'ask') {
                $item = HubItem::where('status','Listed')->lockForUpdate()->findOrFail($v['id']);
                abort_if($me===$item->owner||$blocked->contains($item->owner),403);
                $pending = DB::table('listing_questions')->where('buyer',$me)->whereNull('answer');
                abort_if((clone $pending)->where('listing',$item->id)->exists(),409,'You already have an open question here. Check your sent enquiries.');
                abort_if($pending->count()>=10,422,'Please wait for a reply or remove an older question.');
                DB::table('listing_questions')->insert(['id'=>(string)Str::ulid(),'listing'=>$item->id,
                    'buyer'=>$me,'seller'=>$item->owner,'question'=>$v['body'],'sent'=>now()]);
            } elseif ($intent === 'stock') {
                $stock = $request->validate(['expected'=>'required|integer|between:0,9999','quantity'=>'required|integer|between:0,9999']);
                $item = HubItem::lockForUpdate()->findOrFail($v['id']);
                abort_unless($item->owner===$me,403);
                abort_if($item->category==='Plans'||$item->stock===null,422,'Only physical products have inventory.');
                abort_if($item->stock!==(int)$stock['expected'],409,'Stock changed. Refresh the studio before adjusting it.');
                $item->update(['stock'=>$stock['quantity']]);
            } else abort(422);
            return response()->json(['ok'=>true]);
        });
    }
}
