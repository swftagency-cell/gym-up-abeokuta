<?php

namespace Tests\Feature;

use App\Models\User;
use App\Support\CurrentUser;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProgrammeTest extends TestCase
{
    use RefreshDatabase;
    private function loginAs(string $name): void
    {
        $user = User::whereEmail($name.'@gymup.ng')->firstOrFail();
        $this->withHeaders(['Cookie'=>'gymup_session='.CurrentUser::makeCookie($user)->getValue()]);
    }

    public function test_creator_and_member_have_independent_versions_and_private_progress(): void
    {
        $this->seed();
        $this->loginAs('ada');
        $change = fn ($intent,$data=[]) => $this->postJson('/api/update', ['op'=>'programme','intent'=>$intent]+$data);
        $read = fn () => $this->getJson('/api/feed')->assertOk()->json('programmes.0');
        $move = ['name'=>'Bench press','sets'=>2,'amount'=>8,'rest'=>45];
        $day = ['title'=>'Push','mins'=>20,'moves'=>[$move]];
        $plan = ['title'=>'First steps','level'=>'Beginner','cover'=>'upper','days'=>[['week'=>1,'recovery'=>2]+$day,['week'=>2]+$day]];
        $id = $change('draft', compact('plan'))->assertOk()->json('id');
        $this->loginAs('femi');
        $this->assertNull($read());
        $change('publish',compact('plan','id')+['revision'=>1])->assertForbidden();
        $this->loginAs('ada');
        $change('publish',compact('plan','id')+['revision'=>1])->assertOk();
        $change('draft',compact('plan','id')+['revision'=>1])->assertStatus(409);
        $this->loginAs('femi');
        $attach=fn($routine)=>$this->postJson('/api/update',['op'=>'post','body'=>'Try my session','routine'=>$routine]);
        $attach($id.':1:0')->assertUnprocessable();
        $this->loginAs('ada');
        $attach($id.':1:99')->assertUnprocessable();
        $attach($id.':1:0')->assertOk();
        $this->loginAs('femi');
        $this->getJson('/api/feed')->assertJsonFragment(['routine'=>$id.':1:0']);
        $change('save',compact('id'))->assertOk();
        $change('join',compact('id'))->assertOk();
        $change('schedule',compact('id')+['date'=>'2027-01-10'])->assertOk();
        $change('pause',compact('id'))->assertOk();
        $this->assertSame('paused',$read()['mine']['status']);
        $change('resume',compact('id'))->assertOk();
        $log = ['title'=>'Push','durationMin'=>10,'programmeId'=>$id,'setLog'=>[['exercise'=>'Bench press','reps'=>8]]];
        foreach ([0,0] as $i) {
            $this->postJson('/api/workouts',$log+['programmeDay'=>$i,'clientIdempotencyKey'=>'pg-day-1'])->assertSuccessful();
        }
        $this->assertSame(1,$read()['mine']['done']);
        $this->assertSame(now('Africa/Lagos')->addDays(3)->toDateString(),$read()['mine']['date']);
        $this->loginAs('ada');
        $this->assertArrayNotHasKey('mine',$read());
        $plan['days'][1]['title']='Revised';
        $change('publish',compact('plan','id')+['revision'=>2])->assertOk();
        $this->loginAs('femi');
        $row=$read();
        $this->assertArrayNotHasKey('draft',$row);
        $this->assertArrayNotHasKey('stats',$row);
        $this->assertSame('Revised',$row['live']['days'][1]['title']);
        $this->assertSame('Push',$row['mine']['plan']['days'][1]['title']);
        $this->assertSame(1,$row['mine']['done']);
        $this->postJson('/api/workouts',$log+['programmeDay'=>1])->assertCreated();
        $this->assertSame('finished',$read()['mine']['status']);
        $change('rate',compact('id')+['rating'=>5])->assertOk();
        $this->loginAs('ada');
        $this->assertEquals(1,$read()['stats']['finished']);
        $change('withdraw',compact('id')+['revision'=>3])->assertOk();
        $this->loginAs('femi');
        $this->assertNull($read()['live']);
        $this->assertSame('finished',$read()['mine']['status']);
    }
}
