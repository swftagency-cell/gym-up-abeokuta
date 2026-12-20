<?php

namespace Tests\Feature;

use App\Models\User;
use App\Support\CurrentUser;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class BranchTest extends TestCase
{
    use RefreshDatabase;
    private function asUser($email)
    {
        $user=User::whereEmail($email)->firstOrFail();
        $this->withHeaders(['Cookie'=>'gymup_session='.CurrentUser::makeCookie($user)->getValue()]);
        return $user;
    }
    private function change($intent,$gymId=null,$data=[])
    {
        return $this->postJson('/api/update',['op'=>'branch']+compact('intent','gymId')+$data);
    }
    private function feed()
    {
        return $this->getJson('/api/feed')->assertOk()->json();
    }

    public function test_two_branches_do_not_share_permissions_attendance_or_crew_posts(): void
    {
        $this->seed();
        $staff=$this->asUser('staff@olumostrength.ng');
        $a=$staff->staff_gym_id;
        $b=collect($this->feed()['gyms'])->firstWhere('id','!=',$a)['id'];
        $this->change('code',$b)->assertForbidden();
        $code=$this->change('code',$a)->assertOk()->json('id');
        $this->assertStringNotContainsString($code,json_encode($this->feed()));
        $this->asUser('femi@gymup.ng');
        $this->change('join',$a)->assertForbidden();
        $this->change('review',$a)->assertForbidden();
        $this->change('check',$b,compact('code'))->assertStatus(422);
        $this->change('check',$a,compact('code'))->assertOk();
        $this->change('check',$a,compact('code'))->assertOk();
        $this->assertCount(1,$this->feed()['branches']['visits'][$a]);
        $this->change('review',$a,['stars'=>4,'review'=>'Helpful staff'])->assertOk();
        $this->change('join',$a)->assertOk();
        $this->change('post',$a,['body'=>'Private crew update'])->assertOk();
        $this->assertEmpty($this->feed()['branches']['board']);
        $this->change('rank',$a)->assertOk();
        $this->assertEquals(1,$this->feed()['branches']['board'][$a][0]['total']);
        $this->asUser('ada@gymup.ng');
        $feed=$this->feed();
        $this->assertEmpty($feed['branches']['posts']);
        $this->assertEmpty($feed['branches']['board']);
        $this->assertEmpty($feed['branches']['visits']);
        $this->assertEquals(4,$feed['branches']['reviews'][$a][0]['stars']);
        $this->asUser('femi@gymup.ng');
        $this->change('leave',$a)->assertOk();
        $this->assertEmpty($this->feed()['branches']['posts']);
        $this->asUser($staff->email);
        $this->assertEmpty($this->feed()['branches']['board']);
        $this->change('code',$a)->assertOk();
        $this->change('check',$a,compact('code'))->assertStatus(422);
    }

    public function test_approval_rescheduling_and_revocation(): void
    {
        $this->seed();
        $this->asUser('ada@gymup.ng');
        $payload=['name'=>'New branch','address'=>'10 Main','area'=>'Yaba, Lagos','contact'=>'Front desk','evidence'=>'Case A'];
        $this->change('claim',null,$payload)->assertOk();
        $claim=['id'=>$this->feed()['branches']['claims'][0]['id']];
        $this->change('approve',null,$claim)->assertForbidden();
        $this->asUser('femi@gymup.ng');
        $this->assertEmpty($this->feed()['branches']['claims']);
        $this->asUser('ops@gymup.ng');
        $gymId=$this->change('approve',null,$claim)->assertOk()->json('id');
        $this->change('approve',null,$claim)->assertStatus(409);
        $this->asUser('ada@gymup.ng');
        $this->change('edit',$gymId,['opening_hours'=>'6–10','manager_contact'=>'Front desk','target'=>10,'challenge'=>'Show up','price'=>2400,'duration'=>7,'closed'=>0])->assertOk();
        $this->assertEquals(2400,collect($this->feed()['gyms'])->firstWhere('id',$gymId)['price']);
        $this->change('announce',$gymId,['body'=>'Open day'])->assertOk();
        $this->asUser('femi@gymup.ng');
        $day=now()->addDays(2)->toDateString();
        $id=$this->postJson('/api/update',['op'=>'book_visit']+compact('gymId','day'))->assertOk()->json('id');
        $this->change('visit',$gymId,['status'=>'CONFIRMED','id'=>$id])->assertForbidden();
        $this->asUser('ada@gymup.ng');
        $this->assertContains($gymId,$this->feed()['branches']['managed']);
        $this->change('visit',$gymId,['status'=>'PROPOSED','id'=>$id,'day'=>now()->addDays(3)->toDateString()])->assertOk();
        $this->asUser('femi@gymup.ng');
        $this->change('accept',$gymId,['id'=>$id,'status'=>'CONFIRMED'])->assertOk();
        $this->asUser('ops@gymup.ng');
        $this->change('revoke',null,$claim)->assertOk();
        $this->asUser('ada@gymup.ng');
        $this->change('code',$gymId)->assertForbidden();
        $this->assertEmpty($this->feed()['incomingVisits']);
    }
}
