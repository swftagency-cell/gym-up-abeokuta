<?php

namespace App\Http\Controllers\Api;

use App\Models\Gym;
use App\Models\VisitRequest;
use App\Support\Audit;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

trait GymBranches
{
    private function managedBranches($user)
    {
        if (!$user) return collect();
        if ($user->role === 'OPERATOR') return Gym::where('is_verified',true)->pluck('id');
        $ids = DB::table('branch_claims')->where('user_id',$user->id)->where('status','approved')->pluck('gym_id');
        if ($user->role === 'GYM_STAFF' && $user->staff_gym_id) $ids->push($user->staff_gym_id);
        return $ids->unique()->values();
    }

    private function branchFeed($user,$managed)
    {
        $today = now('Africa/Lagos');
        $date = $today->toDateString();
        $start = $today->copy()->startOfMonth()->toDateString();
        $claims = $mine = $visits = $activity = [];
        $crewIds = $managed;
        if ($user) {
            $claims = DB::table('branch_claims as c')->join('users as u','u.id','=','c.user_id')
                ->when($user->role!=='OPERATOR',fn($q)=>$q->where('c.user_id',$user->id))
                ->select('c.id','c.name','c.gym_id','c.area','c.address','c.status','c.contact','c.evidence','u.display_name','u.email')
                ->orderByDesc('c.updated_at')->get();
            $mine = DB::table('branch_members')->where('user_id',$user->id)
                ->get(['gym_id','goal','joined','ranked','stars','review'])->keyBy('gym_id');
            $crewIds = $managed->merge($mine->where('joined',1)->pluck('gym_id'))->unique();
            $visits = DB::table('branch_visits')->where('user_id',$user->id)
                ->orderByDesc('day')->get(['gym_id','day'])->groupBy('gym_id')->map(fn($rows)=>$rows->pluck('day'));
            if ($managed->isNotEmpty()) {
                $activity = DB::table('branch_members')->whereIn('gym_id',$managed)
                    ->selectRaw('gym_id,count(*) as viewers, sum(joined) as members')->groupBy('gym_id')->get()->keyBy('gym_id');
                $totals = DB::table('branch_visits')->whereIn('gym_id',$managed)->where('day','>=',$start)
                    ->selectRaw('gym_id,count(*) as total')->groupBy('gym_id')->pluck('total','gym_id');
                foreach ($activity as $id=>$row) $row->total = $totals[$id] ?? 0;
            }
        }
        $info = DB::table('branch_settings')->get(['gym_id','photo','trainers','products','challenge','target'])->keyBy('gym_id');
        $reviews = DB::table('branch_members as b')->leftJoin('hub_members as m','b.user_id','=','m.user_id')
            ->whereNotNull('b.stars')->orderByDesc('b.reviewed_at')
            ->get(['b.gym_id','b.stars','b.review','m.name'])->groupBy('gym_id');
        $board = DB::table('branch_visits as v')->join('branch_members as b',fn($q)=>$q->on('v.user_id','=','b.user_id')->on('v.gym_id','=','b.gym_id'))
            ->join('hub_members as m','v.user_id','=','m.user_id')->whereIn('v.gym_id',$crewIds)
            ->where('b.joined',1)->where('b.ranked',1)->where('v.day','>=',$start)
            ->selectRaw('v.gym_id,m.name,count(*) as total')->groupBy('v.gym_id','m.id','m.name')->orderByDesc('total')
            ->get()->groupBy('gym_id')->map(fn($list)=>$list->take(10)->values());
        $posts = DB::table('branch_posts as p')->leftJoin('hub_members as m','m.user_id','=','p.user_id')
            ->where(fn($q)=>$q->where('p.announcement',1)->orWhereIn('p.gym_id',$crewIds))
            ->orderByDesc('p.created_at')->orderByDesc('p.id')
            ->get(['p.id','p.gym_id','p.body','p.announcement','p.created_at','m.name','m.id as author','p.user_id'])
            ->map(function($p) use ($user) {
                $p->own = $p->user_id===$user?->id;
                unset($p->user_id);
                if ($p->announcement) unset($p->name,$p->author);
                return $p;
            })->groupBy('gym_id')->map(fn($rows)=>$rows->take(40)->values());
        return compact('date','claims','managed','mine','visits','activity','info','reviews','board','posts');
    }

    private function branchAction($request,$user,$member)
    {
        $action = $request->validate(['intent'=>'required|in:claim,approve,reject,revoke,edit,visit,accept,view,code,check,goal,join,leave,rank,review,post,announce,remove'])['intent'];
        $uid = $user->id;
        $admin = $user->role==='OPERATOR';
        $day = now('Africa/Lagos')->toDateString();
        $fresh = fn()=>strtolower((string)Str::ulid());
        return DB::transaction(function() use ($request,$action,$user,$member,$uid,$admin,$day,$fresh) {
            if ($action==='claim') {
                $data = $request->validate(['name'=>'required|string|max:100','area'=>'required|string|max:120',
                    'address'=>'required|string|max:210','contact'=>'required|string|max:120','evidence'=>'required|string|max:400',
                    'gym_id'=>'nullable|ulid']);
                if (!empty($data['gym_id'])) {
                    $gym = Gym::where('is_verified',true)->findOrFail($data['gym_id']);
                    $data['name']=$gym->name;
                    $data['area']=$gym->locality ?: $gym->area;
                    $data['address']=$gym->address;
                }
                if (DB::table('branch_claims')->where('user_id',$uid)->where('status','pending')->where('name',$data['name'])->where('address',$data['address'])->exists()) abort(409,'This branch is awaiting review.');
                DB::table('branch_claims')->insert($data+['user_id'=>$uid,'id'=>$fresh(),'status'=>'pending','updated_at'=>now()]);
                return response()->json(['ok'=>true]);
            }
            if (in_array($action,['approve','reject','revoke'],true)) {
                abort_unless($admin,403);
                $query = DB::table('branch_claims')->where('id',$request->validate(['id'=>'required|ulid'])['id']);
                $c = (clone $query)->lockForUpdate()->first();
                abort_unless($c && $c->status===($action==='revoke'?'approved':'pending'),409);
                if ($action==='approve' && !$c->gym_id) {
                    $gym=Gym::create(['name'=>$c->name,'slug'=>Str::slug($c->name).'-'.$fresh(),'area'=>$c->area,
                        'locality'=>$c->area,'address'=>$c->address,'manager_name'=>'Front desk','manager_contact'=>$c->contact,
                        'opening_hours'=>'Contact the gym','equipment'=>[],'amenities'=>[],'description'=>'',
                        'cancellation_terms'=>'Contact the gym','is_verified'=>true,'verified_at'=>now()]);
                    $c->gym_id=$gym->id;
                }
                $query->update(['gym_id'=>$c->gym_id,'status'=>['approve'=>'approved','reject'=>'declined','revoke'=>'revoked'][$action],'updated_at'=>now()]);
                if ($action==='revoke') DB::table('branch_settings')->where('gym_id',$c->gym_id)->update(['desk_code'=>null,'expires'=>null]);
                Audit::log($uid,'BRANCH_'.strtoupper($action),'CLAIM',$c->id,[]);
                return response()->json(['id'=>$c->gym_id]);
            }
            $id = $request->validate(['gymId'=>'required|ulid'])['gymId'];
            $g = Gym::where('is_verified',true)->lockForUpdate()->findOrFail($id);
            $staff = $this->managedBranches($user)->containsStrict($id);
            if (in_array($action,['edit','visit','code','announce'],true)) abort_unless($staff,403);
            $keys = ['user_id'=>$uid,'gym_id'=>$id];
            $members = DB::table('branch_members');
            $mine = (clone $members)->where($keys);
            $row = (clone $mine)->first();
            $settings = DB::table('branch_settings');
            $checked = DB::table('branch_visits')->where($keys)->exists();
            switch ($action) {
                case 'edit':
                    $v=$request->validate(['opening_hours'=>'required|string|max:160','manager_contact'=>'required|string|max:120',
                        'description'=>'nullable|string|max:500','equipment'=>'nullable|string|max:400','amenities'=>'nullable|string|max:400',
                        'trainers'=>'nullable|string|max:240','products'=>'nullable|string|max:240','challenge'=>'required|string|max:80',
                        'target'=>'required|integer|min:1|max:31','price'=>'nullable|integer|min:0|max:20000000',
                        'duration'=>'required|integer|min:1|max:365','image'=>'nullable|string|max:180000','closed'=>'required|boolean']);
                    $split=fn($s)=>array_values(array_filter(array_map('trim',explode(',',(string)$s))));
                    $g->update(['opening_hours'=>$v['opening_hours'],'manager_contact'=>$v['manager_contact'],'description'=>$v['description']??'',
                        'equipment'=>$split($v['equipment']??''),'amenities'=>$split($v['amenities']??''),'is_closed'=>$v['closed']]);
                    $profile = array_intersect_key($v,array_flip(['trainers','products','challenge','target']));
                    if (!empty($v['image'])) {
                        $bytes = base64_decode(explode(',',$v['image'],2)[1]??'',true);
                        $size = $bytes ? @getimagesizefromstring($bytes) : false;
                        if (!$size || !in_array($size['mime'],['image/webp','image/jpeg'],true) || max($size[0],$size[1])>1000
                            || !str_starts_with($v['image'],'data:'.$size['mime'].';base64,')) abort(422,'Choose another image.');
                        $profile['photo']=$this->storePictureIfPresent($uid,$v['image']);
                    }
                    $settings->updateOrInsert(['gym_id'=>$id],$profile);
                    if (isset($v['price'])) {
                        $g->plans()->updateOrCreate(['name'=>'Directory pass'],['price_kobo'=>$v['price']*100,'duration_days'=>$v['duration'],'is_active'=>true]);
                    } else $g->plans()->where('name','Directory pass')->update(['is_active'=>false]);
                    break;
                case 'visit':
                case 'accept':
                    $data=$request->validate(['id'=>'required|ulid','status'=>'required|in:CONFIRMED,PROPOSED,DECLINED',
                        'day'=>'required_if:status,PROPOSED|date_format:Y-m-d|after_or_equal:'.$day]);
                    $visit=VisitRequest::where('gym_id',$id)->lockForUpdate()->findOrFail($data['id']);
                    if ($action==='accept') {
                        abort_unless($visit->user_id===$uid && $visit->status==='PROPOSED' && $data['status']==='CONFIRMED',403);
                    }
                    if (!in_array($visit->status,['PENDING','CONFIRMED','PROPOSED'])) abort(409,'This request is no longer active.');
                    if ($data['status']==='PROPOSED') $visit->preferred_date=$data['day'];
                    $visit->status=$data['status'];
                    $visit->save();
                    break;
                case 'code':
                    abort_if($g->is_closed,409,'Reopen the branch first.');
                    $code=strtoupper(bin2hex(random_bytes(5)));
                    $settings->updateOrInsert(['gym_id'=>$id],['desk_code'=>$code,'expires'=>time()+300]);
                    return response()->json(['id'=>$code]);
                case 'check':
                    $code=$request->validate(['code'=>'required|string|size:10'])['code'];
                    $desk=$settings->where('gym_id',$id)->first();
                    if ($g->is_closed || !$desk || !$desk->desk_code || $desk->expires<=time() || !hash_equals($desk->desk_code,strtoupper($code))) abort(422,'Invalid or expired code. Ask the desk for today’s code.');
                    DB::table('branch_visits')->insertOrIgnore($keys+['day'=>$day]);
                    VisitRequest::where($keys)->where('preferred_date',$day)->whereIn('status',['PENDING','CONFIRMED'])->update(['status'=>'VISITED']);
                    if (!$row) $members->insert($keys);
                    break;
                case 'view':
                    if (!$row && !$staff) $members->insert($keys);
                    break;
                case 'goal':
                    $members->updateOrInsert($keys,$request->validate(['goal'=>'required|integer|min:1|max:31']));
                    break;
                case 'join':
                    if (!$checked && !$staff) abort(403,'Check in before joining the crew.');
                    if (!$member) abort(422,'Create a community profile first.');
                    $members->updateOrInsert($keys,['joined'=>1]);
                    break;
                case 'leave':
                    if ($member) DB::table('branch_buddies')->where(['member'=>$member->id,'gym_id'=>$keys['gym_id']])->delete();
                    $mine->update(['joined'=>0,'ranked'=>0]);
                    break;
                case 'rank':
                    abort_unless($row?->joined && $member,403);
                    $mine->update(['ranked'=>$row->ranked?0:1]);
                    break;
                case 'review':
                    if (!$checked || $staff) abort(403,'Only checked-in visitors can review a gym.');
                    $v=$request->validate(['stars'=>'required|integer|between:1,5','review'=>'required|string|max:280']);
                    $mine->update($v+['reviewed_at'=>now()]);
                    break;
                case 'post':
                case 'announce':
                    if ($action==='post') abort_unless($row?->joined && $member,403);
                    $text=$request->validate(['body'=>'required|string|max:500'])['body'];
                    DB::table('branch_posts')->insert($keys+['id'=>$fresh(),'announcement'=>(int)($action==='announce'),'body'=>$text,'created_at'=>now()]);
                    break;
                case 'remove':
                    DB::table('branch_posts')->where('gym_id',$id)->where('id',$request->validate(['id'=>'required|ulid'])['id'])
                        ->when(!$staff,fn($q)=>$q->where('user_id',$uid))->delete();
                    break;
            }
            return response()->json(['id'=>$id]);
        });
    }
}
