<?php

namespace App\Http\Controllers\Api;

use App\Models\HubMember;
use App\Models\AuditEvent;
use App\Support\Audit;
use App\Models\User;
use App\Models\UserAppState;
use App\Support\CurrentUser;
use App\Support\AccountEmail;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

final class MemberControl
{
    public function handle(Request $request, User $user, ?HubMember $member): JsonResponse
    {
        abort_unless($request->isJson() && $request->header('X-Gym-Profile') === 'user_'.$user->id,403);
        $action = $request->input('intent');
        $sid = $request->attributes->get('gymDevice');
        if ($action === 'status') {
            $data = UserAppState::where('user_id',$user->id)->first()?->state_json ?? [];
            $devices = DB::table('sessions')->where('user_id',$user->id)->where('payload','like','gymup:%')
                ->latest('last_activity')->get()->filter(fn($s)=>(int) substr($s->payload,6)>time())
                ->map(fn($s)=>['id'=>$s->id,'agent'=>$s->user_agent,'current'=>$s->id===$sid,'seen'=>$s->last_activity,'expires'=>(int)substr($s->payload,6)])->values();
            $events = AuditEvent::where('actor_id',$user->id)->whereIn('action',[
                'USER_REGISTERED','SIGNED_IN','DATA_EXPORT_DOWNLOADED','PASSWORD_CHANGED','EMAIL_CHANGED',
                'DEVICE_ENDED','OTHERS_ENDED','ALL_ENDED','PROFILE_PRIVATE','PROFILE_PUBLIC','PASSWORD_RESET',
            ])->latest('id')->limit(15)->get(['action','created_at']);
            return response()->json(['events'=>$events,'email'=>$user->email,'verified'=>($data['verifiedEmail']??null)===$user->email,
                'private'=>(bool)($data['profileHidden']??false),'mail'=>(bool)config('gymup.recovery'),
                'devices'=>$devices],200,['Cache-Control'=>'private, no-store']);
        }

        if ($action !== 'library') {
            $limiter = 'account-action:'.$user->id;
            abort_if(RateLimiter::tooManyAttempts($limiter,12),429,'Try again in a minute.');
            RateLimiter::hit($limiter,60);
        }

        return DB::transaction(function () use ($request,$user,$member,$action,$sid) {
            $u = User::whereKey($user->id)->lockForUpdate()->firstOrFail();
            abort_unless($u->session_version === $user->session_version && CurrentUser::resolveExplicit($request),401);
            if (in_array($action,['betaSubmit','betaInbox','betaTriage','betaMine','betaReply','betaDelete'],true)) {
                return (new BetaDesk)->handle($request,$u,$action);
            }
            $row = UserAppState::firstOrNew(['user_id'=>$u->id]);
            $data = \App\Support\MemberProgress::retained($row->state_json ?? []);
            if ($action === 'library') return $this->library($request,$row,$data);
            if ($action === 'privacy') {
                $data['profileHidden'] = $request->validate(['private'=>'required|boolean'])['private'] ? true : false;
                Audit::log($u->id,$data['profileHidden']?'PROFILE_PRIVATE':'PROFILE_PUBLIC','USER',$u->id);
            } elseif ($action === 'logoutOthers') {
                abort_unless($sid,401);
                $this->password($request,$u);
                DB::table('sessions')->where('user_id',$u->id)->where('id','<>',$sid)
                    ->where('payload','like','gymup:%')->update(['payload'=>'revoked']);
                DB::table('reminder_devices')->where('user_id',$u->id)->where('device','<>',$sid)->delete();
                Audit::log($u->id,'OTHERS_ENDED','USER',$u->id);
                return response()->json(['ok'=>true]);
            } elseif ($action === 'revoke') {
                $device = $request->validate(['device'=>'required|string|max:64'])['device'];
                abort_if($device===$sid,422,'Use Sign out on this device.');
                CurrentUser::revoke($u,$device);
                Audit::log($u->id,'DEVICE_ENDED','USER',$u->id);
                return response()->json(['ok'=>true]);
            } elseif ($action === 'logoutAll') {
                Audit::log($u->id,'ALL_ENDED','USER',$u->id);
                $u->increment('session_version');
                CurrentUser::forgetDevices($u);
                return response()->json(['ok'=>true])->withCookie(CurrentUser::expireCookie());
            } elseif (in_array($action,['verify','email','confirm'],true)) {
                abort_unless(config('gymup.recovery'),503,'Email delivery is unavailable.');
                if ($action !== 'confirm') {
                    $email = $u->email;
                    if ($action === 'email') {
                        $this->password($request,$u);
                        $email = strtolower($request->validate(['email'=>'required|email|max:180'])['email']);
                        abort_if(CurrentUser::reserved($email)||User::where('email',$email)->exists(),422,'Choose another email address.');
                    }
                    $limit = 'email-send:'.$u->id;
                    abort_if(RateLimiter::tooManyAttempts($limit,3),429,'Please wait before requesting a new code.');
                    RateLimiter::hit($limit,600);
                    $code = (string) random_int(100000,999999);
                    $data['confirmation']=['email'=>$email,'key'=>Hash::make($code),'expires'=>time()+600,'version'=>$u->session_version,'sid'=>$sid];
                    $mail = AccountEmail::verification($code, $action==='email');
                    Mail::send(AccountEmail::VIEWS, $mail, fn($m)=>$m->to($email)->subject($mail['heading'].' · Gym Up'));
                } else {
                    $check=$data['confirmation']??null;
                    $code=$request->validate(['code'=>'required|digits:6'])['code'];
                    $limit='email-check:'.$u->id;
                    abort_if(RateLimiter::tooManyAttempts($limit,6),429,'Please try again in 10 minutes.');
                    RateLimiter::hit($limit,600);
                    abort_unless($check && $check['expires']>time() && $check['version']===$u->session_version
                        && $check['sid']===$sid && Hash::check((string)$code,$check['key']),422,'Invalid or expired code.');
                    unset($data['confirmation']);
                    $data['verifiedEmail']=$check['email'];
                    if ($u->email!==$check['email']) {
                        $this->password($request,$u);
                        abort_if(User::where('email',$check['email'])->exists(),422,'Choose another email address.');
                        DB::table('password_reset_tokens')->whereIn('email',[$u->email,$check['email']])->delete();
                        Audit::log($u->id,'EMAIL_CHANGED','USER',$u->id);
                        $u->email=$check['email'];
                        $row->state_json=$data;
                        $row->save();
                        return $this->rotate($u);
                    }
                }
            } elseif ($action === 'password') {
                $this->password($request,$u);
                $new=$request->validate(['password'=>'required|string|min:10|max:72|confirmed|different:current'])['password'];
                abort_if(strlen($new)>72,422,'Password must fit within 72 bytes.');
                Audit::log($u->id,'PASSWORD_CHANGED','USER',$u->id);
                $u->password=Hash::make($new);
                DB::table('password_reset_tokens')->where('email',$u->email)->delete();
                return $this->rotate($u);
            } elseif ($action === 'delete') {
                $this->password($request,$u);
                $request->validate(['confirmation'=>'required|in:DELETE']);
                return $this->remove($u,$member);
            } else {
                abort(422,'Unknown account setting.');
            }
            $row->state_json=$data;
            $row->save();
            return response()->json(['ok'=>true]);
        });
    }

    private function password(Request $request,User $u): void
    {
        $value=$request->validate(['current'=>'required|string|max:256'])['current'];
        abort_unless(Hash::check($value,$u->password),422,'Check your current password.');
    }

    private function rotate(User $u): JsonResponse
    {
        $u->session_version++;
        $u->save();
        CurrentUser::forgetDevices($u);
        return response()->json(['ok'=>true])->withCookie(CurrentUser::makeCookie($u));
    }

    private function remove(User $u,?HubMember $member): JsonResponse
    {
        // Preserve other members' access to shared records until responsibility transfers.
        abort_if($u->role==='OPERATOR'||$u->staff_gym_id||DB::table('crews')->where('host_id',$u->id)->exists()
            ||DB::table('branch_claims')->where('user_id',$u->id)->whereRaw("lower(status) = 'approved'")->exists()
            ||DB::table('orders')->where('user_id',$u->id)->exists(),409,'Transfer account responsibilities and resolve any orders with support before deletion.');
        if ($member) {
            $id=$member->id;
            abort_if(DB::table('hub_orders')->where('seller',$id)->orWhere('buyer',$id)->exists()
                ||DB::table('programme_members')->whereIn('programme_id',DB::table('training_programmes')->select('id')->where('owner',$id))->exists(),
                409,'Contact support to resolve orders or enrolled members before deleting this account.');
            $posts=DB::table('hub_posts')->where('owner',$id)->pluck('id');
            $comments=DB::table('hub_comments')->where('owner',$id)->orWhereIn('post_id',$posts);
            ChatGptHubController::clearDiscussion($comments->pluck('id'));
            $comments->delete();
            DB::table('hub_links')->whereIn('kind',['audience','routine'])->whereIn('owner',$posts)->delete();
            DB::table('hub_links')->where('owner',$id)->orWhere('target',$id)->orWhereIn('target',$posts)->delete();
            foreach (['hub_posts','hub_messages','hub_items'] as $table) DB::table($table)->where('owner',$id)->delete();
        }
        DB::table('password_reset_tokens')->where('email',$u->email)->delete();
        DB::table('hub_pictures')->where('user_id',$u->id)->delete();
        CurrentUser::forgetDevices($u);
        AuditEvent::where('actor_id',$u->id)->where('action','BETA_REPORT')->delete();
        $u->delete();
        return response()->json(['ok'=>true])->withCookie(CurrentUser::expireCookie());
    }

    private function library(Request $request,UserAppState $row,array $data): JsonResponse
    {
        $input=$request->validate(['field'=>'required|in:trainingWeek,usualMeals','base'=>'nullable|uuid','revision'=>'required|uuid','value'=>'present|array']);
        $key=$input['field'];
        $version=$data['libraryVersions'][$key]??null;
        if ($version===$input['revision']) return response()->json(['ok'=>true]);
        if ($version!==($input['base']??null)) {
            return response()->json(['conflict'=>true,'version'=>$version,'value'=>$data[$key]??[]],409);
        }
        abort_if(strlen(json_encode($input['value']))>160000,422,'Saved library too large.');
        $rules=$key==='trainingWeek' ? $this->planRules() : [
            'value'=>'array|list|max:24',
            'value.*'=>'array:title,rows','value.*.title'=>'required|string|max:50',
            'value.*.rows'=>'required|array|list|min:1|max:20',
            'value.*.rows.*'=>'array:name,base,portion,label,grams,values',
            'value.*.rows.*.name'=>'required|string|max:120','value.*.rows.*.label'=>'nullable|string|max:100',
            'value.*.rows.*.grams'=>'required|boolean','value.*.rows.*.base'=>'required|numeric|gt:0|max:10000',
            'value.*.rows.*.portion'=>'required|numeric|gt:0|max:5000',
            'value.*.rows.*.values'=>'required|array|list|size:4','value.*.rows.*.values.*'=>'required|numeric|min:0|max:100000',
        ];
        $value=Validator::make(['value'=>$input['value']],$rules)->validate()['value'];
        $data[$key]=$value;
        $data['libraryVersions'][$key]=$input['revision'];
        $row->state_json=$data;
        $row->save();
        return response()->json(['ok'=>true]);
    }

    private function planRules(): array
    {
        $moves=['Dumbbell row','Bench press','Shoulder press','Lat pulldown','Biceps curl','Triceps extension','Push-up','Reverse fly','Goblet squat','Reverse lunge','Hip thrust','Romanian deadlift','Calf raise','Step-up','Warm-up walk','Easy jog','Brisk walk','Steady run','Cool-down walk','Chair squat','Wall push-up','Glute bridge','Bird dog','Standing calf raise','Shoulder rolls','Cat-cow','Seated rotations','Hip circles','Ankle circles'];
        return [
            'value'=>'required|array:id,start,end,settings,days','value.id'=>'required|uuid',
            'value.start'=>'required|date_format:Y-m-d','value.end'=>'required|date_format:Y-m-d',
            'value.settings'=>'required|array:focus,level,place,kit,minutes,days',
            'value.settings.focus'=>'required|string|max:50','value.settings.level'=>'required|string|max:40',
            'value.settings.place'=>'required|in:Gym,Home,Outdoors','value.settings.kit'=>'required|in:Bodyweight,Chair,Dumbbells,Gym',
            'value.settings.minutes'=>'required|integer|between:10,60','value.settings.days'=>'required|array|list|min:1|max:7',
            'value.settings.days.*'=>'integer|between:0,6|distinct',
            'value.days'=>'required|array|list|min:1|max:7','value.days.*'=>'array:title,mins,moves,reason,date,completed',
            'value.days.*.title'=>'required|string|max:60','value.days.*.reason'=>'required|string|max:250',
            'value.days.*.date'=>'required|date_format:Y-m-d|distinct','value.days.*.mins'=>'required|integer|between:1,60',
            'value.days.*.completed'=>'sometimes|uuid','value.days.*.moves'=>'required|array|list|min:1|max:12',
            'value.days.*.moves.*'=>'array:name,sets,amount,kg,rest,cue','value.days.*.moves.*.name'=>['required',Rule::in($moves)],
            'value.days.*.moves.*.sets'=>'required|integer|between:1,12','value.days.*.moves.*.amount'=>'required|integer|between:1,3600',
            'value.days.*.moves.*.rest'=>'required|integer|between:0,600','value.days.*.moves.*.kg'=>'nullable|numeric|between:0,1500',
            'value.days.*.moves.*.cue'=>'nullable|string|max:240',
        ];
    }
}
