<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\UserAppState;
use App\Support\CurrentUser;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Tests\TestCase;

class MemberControlTest extends TestCase
{
    use RefreshDatabase;

    private function member(string $who='test'): User
    {
        $email=$who.'@example.test';
        $this->postJson('/api/auth/register',compact('email')+['displayName'=>'Example','password'=>'member-password-887','isAdultConfirmed'=>true])->assertCreated();
        return User::whereEmail($email)->firstOrFail();
    }

    private function asDevice(User $user, ?string $token=null): string
    {
        $cookie=$token??CurrentUser::makeCookie($user)->getValue();
        $this->withHeaders(['Cookie'=>'gymup_session='.$cookie,'X-Gym-Profile'=>'user_'.$user->id]);
        return $cookie;
    }

    private function control($intent,$extra=[])
    {
        return $this->postJson('/api/update',['op'=>'control','intent'=>$intent]+$extra);
    }

    public function test_devices_revoke_logout_and_rotate_password(): void
    {
        $u=$this->member();
        $token=$this->asDevice($u);
        $device=collect($this->control('status')->assertOk()->json('devices'))->firstWhere('current',true)['id'];
        $current=$this->asDevice($u);
        $this->control('revoke',compact('device'))->assertOk();
        $this->asDevice($u,$token);
        $this->control('status')->assertUnauthorized();
        $this->asDevice($u,$current);
        $this->control('password',['current'=>'incorrect','password'=>'new-password','password_confirmation'=>'new-password'])->assertStatus(422);
        $this->control('password',['current'=>'member-password-887','password'=>'new-password','password_confirmation'=>'new-password'])->assertOk();
        $this->assertTrue(Hash::check('new-password',$u->fresh()->password));
        $this->control('status')->assertUnauthorized();
        $this->asDevice($u->fresh());
        $this->control('logoutAll')->assertOk();
        $this->control('status')->assertUnauthorized();
        $this->asDevice($u->fresh());
        $this->postJson('/api/auth/logout')->assertOk();
        $this->control('status')->assertUnauthorized();
    }

    public function test_email_requires_one_time_proof_and_current_password(): void
    {
        $u=$this->member();
        $this->asDevice($u);
        config(['gymup.recovery'=>false]);
        $this->control('verify')->assertStatus(503);
        config(['gymup.recovery'=>true]);
        $code=null;
        Mail::shouldReceive('send')->twice()->andReturnUsing(function($views,$data)use(&$code){
            $code=$data['verificationCode'];
            $this->assertMatchesRegularExpression('/^[0-9]{6}$/',$code);
            $this->assertStringContainsString($code,view($views['html'],$data)->render());
        });
        $this->control('verify')->assertOk();
        $this->control('confirm',['code'=>'000000'])->assertStatus(422);
        $this->control('confirm',compact('code'))->assertOk();
        $this->control('status')->assertJsonPath('verified',true);
        $this->control('confirm',compact('code'))->assertStatus(422);
        $current='member-password-887';
        $email='test-new@example.test';
        $this->control('email',compact('email','current'))->assertOk();
        $this->control('confirm',compact('code'))->assertStatus(422);
        $this->control('confirm',compact('code','current'))->assertOk();
        $this->assertSame($email,$u->fresh()->email);
        $this->control('status')->assertUnauthorized();
    }

    public function test_member_library_is_private_validated_and_conflict_aware(): void
    {
        $u=$this->member();
        $this->asDevice($u);
        $field='usualMeals';
        $value=[['title'=>'Suya','rows'=>[['name'=>'Suya','base'=>100,'portion'=>100,'label'=>'g','grams'=>true,'values'=>[200,30,1,5]]]]];
        $revision=(string)Str::uuid();
        $input=compact('field','value','revision');
        $this->control('library',$input)->assertOk();
        $this->control('library',$input)->assertOk();
        $this->control('library',['revision'=>(string)Str::uuid()]+$input)->assertStatus(409);
        $this->control('library',['value'=>[['image'=>'private']],'base'=>$revision,'revision'=>(string)Str::uuid()]+$input)->assertStatus(422);
        $this->postJson('/api/update',['op'=>'preferences','changes'=>['cal'=>2200,'verifiedEmail'=>$u->email]])->assertOk();
        $this->asDevice($u);
        $this->getJson('/api/feed')->assertJsonPath('savedState.usualMeals.0.title','Suya');
        $this->control('status')->assertJsonPath('verified',false);
        $this->getJson('/api/account/export')->assertJsonPath('savedLibrary.usualMeals.0.title','Suya');
        $this->asDevice($this->member('second'));
        $this->getJson('/api/feed')->assertJsonMissingPath('savedState.usualMeals');
    }

    public function test_profile_privacy_and_confirmed_account_removal(): void
    {
        $u=$this->member();
        $this->asDevice($u);
        $this->postJson('/api/update',['op'=>'member','name'=>'Private Tester','role'=>'Member'])->assertOk();
        $this->postJson('/api/update',['op'=>'post','body'=>'Member update'])->assertOk();
        $this->control('privacy',['private'=>true])->assertOk();
        $this->getJson('/api/feed')->assertJsonFragment(['body'=>'Member update']);
        $other=$this->member('observer');
        $this->asDevice($other);
        $this->getJson('/api/feed')->assertJsonMissing(['body'=>'Member update'])->assertJsonMissing(['name'=>'Private Tester']);
        $this->asDevice($u);
        $this->control('privacy',['private'=>false])->assertOk();
        $this->asDevice($other);
        $this->getJson('/api/feed')->assertJsonFragment(['body'=>'Member update']);
        $this->asDevice($u);
        $this->control('delete',['current'=>'member-password-887'])->assertStatus(422);
        $this->control('delete',['current'=>'wrong','confirmation'=>'DELETE'])->assertStatus(422);
        $this->control('delete',['current'=>'member-password-887','confirmation'=>'DELETE'])->assertOk();
        $this->assertDatabaseMissing('users',['id'=>$u->id]);
        $this->assertDatabaseMissing('hub_posts',['body'=>'Member update']);
        $this->assertDatabaseHas('users',['id'=>$other->id]);
        $this->control('status')->assertUnauthorized();
    }

    public function test_resend_receives_codes_and_laravel_recovery_links(): void
    {
        $u=$this->member();
        $this->asDevice($u);
        config(['gymup.recovery'=>true,'mail.default'=>'resend','services.resend.key'=>'dummy-transport',
            'mail.from.address'=>'test@example.test','app.url'=>'https://example.test']);
        \Illuminate\Support\Facades\Http::fake(['api.resend.com/*'=>\Illuminate\Support\Facades\Http::response(['id'=>'test-id'])]);
        $this->control('verify')->assertOk();
        $this->postJson('/api/auth/forgot',['email'=>$u->email])->assertOk();
        \Illuminate\Support\Facades\Http::assertSentCount(2);
        \Illuminate\Support\Facades\Http::assertSent(fn($r)=>str_contains($r['html']??'', 'Verify your email') && str_contains($r['text']??'', '10 minutes'));
        \Illuminate\Support\Facades\Http::assertSent(fn($r)=>str_contains($r['text']??'', 'https://example.test/#Recover/') && str_contains($r['html']??'', '60 minutes') && str_contains($r['html']??'', rawurlencode($u->email)));
        \Illuminate\Support\Facades\Http::assertSent(fn($r)=>$r['to']===[$u->email] && str_contains($r['text']??'','verification code'));
        \Illuminate\Support\Facades\Http::assertSent(fn($r)=>str_contains($r['html']??'','https://example.test/#Recover/'));
    }
    public function test_sign_out_others_keeps_current_device_and_other_members(): void
    {
        $u=$this->member();
        $a=$this->asDevice($u);
        $b=$this->asDevice($u);
        $other=$this->member('other');
        $c=$this->asDevice($other);
        $this->asDevice($u,$b);
        $this->control('logoutOthers',['current'=>'no'])->assertUnprocessable();
        $this->control('logoutOthers',['current'=>'member-password-887'])->assertOk();
        $this->control('status')->assertJsonCount(1,'devices')->assertJsonPath('devices.0.current',true)
            ->assertJsonPath('events.0.action','OTHERS_ENDED');
        $this->asDevice($u,$a);
        $this->control('status')->assertUnauthorized();
        $this->asDevice($other,$c);
        $this->control('status')->assertOk()->assertJsonMissing(['action'=>'OTHERS_ENDED']);
    }

    public function test_feedback_is_private_answerable_and_removable(): void
    {
        $u=$this->member();
        $a=$this->asDevice($u);
        $this->control('betaSubmit',['topic'=>'Food','message'=>'Scan preview is too small','platform'=>'iPhone','secret'=>'ignored'])->assertOk();
        $ticket=$this->control('betaMine')->assertJsonCount(1,'items')->assertJsonMissing(['secret'=>'ignored'])->json('items.0.ticket');
        $this->control('betaInbox')->assertForbidden();
        $this->getJson('/api/feed')->assertDontSee('Scan preview');
        $other=$this->member('other');
        $this->asDevice($other);
        $this->control('betaMine')->assertJsonCount(0,'items');
        $this->control('betaDelete',compact('ticket'))->assertNotFound();
        $reply='Thanks for reporting.';
        $this->control('betaReply',compact('ticket','reply'))->assertForbidden();
        $other->role='OPERATOR';
        $other->save();
        $this->asDevice($other);
        $this->control('betaInbox')->assertOk()->assertJsonCount(1,'items');
        $this->control('betaReply',compact('ticket','reply'))->assertOk();
        $this->control('betaInbox')->assertJsonCount(0,'items');
        $this->asDevice($u,$a);
        $this->control('betaMine')->assertJsonPath('items.0.reply',$reply);
        $this->control('betaDelete',compact('ticket'))->assertOk();
        $this->control('betaMine')->assertJsonCount(0,'items');
    }
}
