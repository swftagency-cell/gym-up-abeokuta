<?php

namespace Tests\Feature;

use App\Models\User;
use App\Support\CurrentUser;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class StudioDeskTest extends TestCase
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

    private function desk($intent, $fields=[])
    {
        return $this->updateHub('desk', compact('intent')+$fields);
    }

    public function test_inventory_and_enquiries_are_private_and_conflict_safe(): void
    {
        [$seller,$owner]=$this->createMember('Seller');
        $product=['category'=>'Equipment','title'=>'Training mat','terms'=>'Pickup only','pickupArea'=>'Lagos','description'=>'Textured mat for training','price'=>9000,'stock'=>5];
        $id=$this->updateHub('item',$product)->assertOk()->json('id');
        $this->desk('stock',compact('id')+['quantity'=>0,'expected'=>5])->assertOk();
        $this->desk('stock',compact('id')+['quantity'=>3,'expected'=>5])->assertStatus(409);
        $this->updateHub('item',compact('id')+['expectedStock'=>5]+$product)->assertStatus(409);
        $this->desk('ask',compact('id')+['body'=>'Ask myself'])->assertForbidden();
        [$buyer,$who]=$this->createMember('Buyer');
        $this->desk('stock',compact('id')+['quantity'=>20,'expected'=>0])->assertForbidden();
        $ask=compact('id')+['body'=>'When will the mat be available?'];
        $this->updateHub('item',compact('id')+$product)->assertForbidden();
        $this->desk('ask',$ask)->assertOk();
        $this->desk('ask',$ask)->assertStatus(409);
        $ticket=$this->desk('questions',['box'=>'sent'])->assertOk()->json('rows.0.id');
        $reply=['id'=>$ticket,'body'=>'Next Tuesday'];
        $this->desk('answer',$reply)->assertForbidden();
        $this->createMember('Third');
        $this->desk('answer',$reply)->assertNotFound();
        $this->desk('questions',['box'=>'received'])->assertJsonCount(0,'rows');
        $this->withHeaders($seller);
        $this->desk('questions',['box'=>'received','open'=>true])->assertJsonCount(1,'rows');
        $this->desk('answer',$reply)->assertOk();
        $this->desk('answer',$reply)->assertStatus(409);
        $this->withHeaders($buyer);
        $this->desk('questions',['box'=>'sent'])->assertJsonPath('rows.0.answer','Next Tuesday');
        $this->desk('removeQuestion',['id'=>$ticket])->assertOk();
        $this->assertDatabaseCount('listing_questions',0);
        $this->updateHub('boundary',['intent'=>'block','id'=>$owner])->assertOk();
        $this->desk('ask',$ask)->assertForbidden();
        $this->assertDatabaseHas('hub_items',['id'=>$id,'stock'=>0]);
    }

    public function test_aggregate_signals_and_triage_are_operator_only(): void
    {
        [$headers]=$this->createMember('Tester');
        $this->desk('signals')->assertForbidden();
        $this->desk('signal',['platform'=>'Web','metric'=>'text'])->assertUnprocessable();
        for ($i=0;$i<2;$i++) $this->desk('signal',['platform'=>'Web','metric'=>'script','message'=>'private'])->assertOk();
        $this->assertDatabaseCount('beta_counters',1);
        $this->assertDatabaseHas('beta_counters',['total'=>2,'metric'=>'script']);
        $this->updateHub('control',['intent'=>'betaSubmit','topic'=>'Marketplace','impact'=>'Blocked','message'=>'I cannot see this','platform'=>'Web'])->assertOk();
        $ticket=$this->updateHub('control',['intent'=>'betaMine'])->json('items.0.ticket');
        $this->updateHub('control',['intent'=>'betaTriage','ticket'=>$ticket])->assertForbidden();
        $this->createMember('Operator');
        User::whereEmail('operator@example.test')->update(['role'=>'OPERATOR']);
        $this->desk('signals')->assertOk()->assertJsonMissing(['message'=>'private']);
        $this->updateHub('control',['intent'=>'betaTriage','ticket'=>$ticket])->assertOk();
        $this->updateHub('control',['intent'=>'betaInbox','bucket'=>'reviewing'])->assertJsonPath('items.0.impact','Blocked');
        $this->updateHub('control',['intent'=>'betaReply','ticket'=>$ticket,'reply'=>'Now fixed'])->assertOk();
        $this->updateHub('control',['intent'=>'betaInbox','bucket'=>'answered'])->assertJsonCount(1,'items');
        $this->withHeaders($headers);
        $this->updateHub('control',['intent'=>'betaMine'])->assertJsonPath('items.0.reply','Now fixed');
    }

    public function test_attendance_is_branch_scoped_and_counts_repeat_visitors(): void
    {
        $this->seed();
        $user=User::whereEmail('staff@olumostrength.ng')->firstOrFail();
        $id=$user->staff_gym_id;
        $this->withHeaders(['Cookie'=>'gymup_session='.CurrentUser::makeCookie($user)->getValue(),'X-Gym-Profile'=>'user_'.$user->id]);
        $this->desk('attendance',['id'=>'other'])->assertForbidden();
        foreach ([0,3,10] as $ago) DB::table('branch_visits')->insert(['user_id'=>$user->id,'gym_id'=>$id,'day'=>now('Africa/Lagos')->subDays($ago)->toDateString()]);
        $response=$this->desk('attendance',compact('id'))->assertOk();
        $this->assertEquals(1,$response->json('periods.7.repeaters'));
        $this->assertStringNotContainsString($user->id,$response->content());
    }

    public function test_creator_insights_are_scoped_to_signed_in_owner(): void
    {
        [$ownerHeaders,$owner]=$this->createMember('One');
        [$otherHeaders,$other]=$this->createMember('Two');
        $visitor=User::whereEmail('two@example.test')->firstOrFail()->id;
        foreach ([0,28,56] as $ago) DB::table('creator_events')->insert(compact('owner','visitor')+[
            'subject'=>'profile','day'=>now('Africa/Lagos')->subDays($ago)->toDateString(),
        ]);
        $this->desk('insights',['id'=>$owner])->assertJsonCount(0,'events');
        $this->withHeaders($ownerHeaders);
        $this->desk('insights')->assertOk()->assertJsonCount(2,'events')->assertJsonMissing(['visitor'=>$visitor]);
        $this->withHeaders(['X-Gym-Profile'=>$otherHeaders['X-Gym-Profile']]);
        $this->desk('insights')->assertUnauthorized();
    }
}
