<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\NutritionScanner;
use App\Support\CurrentUser;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class PersonalisationTest extends TestCase
{
    use RefreshDatabase;

    private function member(): void
    {
        $this->seed();
        $user = User::whereEmail('femi@gymup.ng')->firstOrFail();
        $this->withHeaders(['Cookie'=>'gymup_session='.CurrentUser::makeCookie($user)->getValue()]);
    }

    private function mockGemini(array $output): void
    {
        config(['gymup.gemini_api_key'=>'test-only']);
        Http::fake(['*'=>Http::response(['candidates'=>[['content'=>['parts'=>[['text'=>json_encode($output)]]]]]])]);
    }

    public function test_multi_food_fallback_and_unknown_phrase(): void
    {
        $this->seed();
        config(['gymup.gemini_api_key'=>'']);
        $this->postJson('/api/nutrition/scan-photo',['mealHint'=>'200 g jollof rice, grilled chicken and dodo, zzzunknown'])
            ->assertOk()->assertJsonPath('mode','LOCAL_FALLBACK')->assertJsonCount(3,'items')
            ->assertJsonPath('items.0.grams',200)->assertJsonPath('unmatched.0','zzzunknown');
    }

    public function test_unusable_model_rows_are_excluded(): void
    {
        $valid = ['name'=>'Yam','grams'=>150,'unitLabel'=>'1 piece','quantity'=>1,
            'caloriesKcal'=>180,'proteinG'=>2,'carbsG'=>39,'fatG'=>0];
        $this->mockGemini(['items'=>[null,['proteinG'=>-1]+$valid,['quantity'=>100]+$valid,$valid]]);
        $this->postJson('/api/nutrition/scan-photo',['imageBase64'=>'YWJj','mimeType'=>'image/jpeg'])
            ->assertOk()->assertJsonPath('mode','GEMINI_LIVE')->assertJsonCount(1,'items')
            ->assertJsonPath('items.0.grams',150);
    }

    public function test_package_does_not_mix_serving_and_hundred_gram_values(): void
    {
        Http::fake(['*'=>Http::response(['status'=>1,'product'=>['serving_size'=>'20 g','nutriments'=>[
            'energy-kcal_serving'=>50,'energy-kcal_100g'=>250,'proteins_100g'=>6,'carbohydrates_100g'=>32,'fat_100g'=>11,
        ]]])]);
        $result = app(NutritionScanner::class)->lookupBarcode('0000000000001');
        $this->assertEquals(250,$result['item']['caloriesKcal']);
        $this->assertEquals('100 g',$result['item']['unitLabel']);
    }

    public function test_workout_assistant_limits_and_filters_model_output(): void
    {
        $this->member();
        $this->mockGemini(['kit'=>'Dumbbells','minutes'=>25,'days'=>[-1,0,0,2,4,7],
            'level'=>'elite','exercises'=>['unsafe'],'targetWeight'=>500]);
        $this->postJson('/api/update',['op'=>'workout_preferences','request'=>'Dumbbells for 25 minutes Mon Wed Fri'])
            ->assertOk()->assertExactJson(['preferences'=>['kit'=>'Dumbbells','minutes'=>25,'days'=>[0,2,4]]]);
        Http::assertSentCount(1);
        $this->postJson('/api/update',['op'=>'workout_preferences','request'=>str_repeat('x',241)])->assertStatus(422);
    }

    public function test_assistant_outage_leaves_the_form_usable(): void
    {
        $this->member();
        config(['gymup.gemini_api_key'=>'test-only']);
        Http::fake(['*'=>Http::response([],503)]);
        $this->postJson('/api/update',['op'=>'workout_preferences','request'=>'home workout'])
            ->assertOk()->assertJsonPath('preferences',[]);
    }

    public function test_studio_auth_keys_also_support_the_aq_prefix(): void
    {
        config(['gymup.gemini_api_key'=>'AQ.test-studio']);
        Http::fake([
            'aiplatform.googleapis.com/*'=>Http::response([],403),
            'generativelanguage.googleapis.com/*'=>Http::response([
                'candidates'=>[['content'=>['parts'=>[['text'=>'{"minutes":25}']]]]],
            ]),
        ]);
        $assistant = app(\App\Services\TrainingAssistant::class);
        $this->assertSame(['minutes'=>25], $assistant->interpret('25 minutes'));
        Http::assertSentCount(2);
        Http::assertSent(fn ($r) => $r->hasHeader('x-goog-api-key','AQ.test-studio') && !str_contains($r->url(),'key='));
    }

    public function test_spoons_pieces_fractions_and_uncertain_foods(): void
    {
        $this->seed();
        config(['gymup.gemini_api_key'=>'']);
        $scan=fn($mealHint)=>$this->postJson('/api/nutrition/scan-photo',compact('mealHint'))->assertOk();
        $scan('two cooking spoons of jollof rice, two eggs, half a wrap of eba, 1 slice of yam, mystery')
            ->assertJsonCount(4,'items')->assertJsonPath('items.0.grams',300)
            ->assertJsonPath('items.1.grams',100)->assertJsonPath('items.3.grams',90)
            ->assertJsonPath('unmatched.0','mystery');
        $scan('0.2 kg fried rice, 2 balls of akara, 3 servings of boiled egg')
            ->assertJsonPath('items.0.grams',200)->assertJsonPath('items.0.name','Nigerian Fried Rice')
            ->assertJsonPath('items.1.grams',80)->assertJsonPath('items.2.grams',150);
        $scan('0 eggs, 40 eggs, 8kg jollof rice, 1 ladle of egg')->assertJsonCount(0,'items');
    }

    public function test_label_requires_complete_values_and_never_guesses_from_hint(): void
    {
        $item=['name'=>'Cereal','unitLabel'=>'100 g','grams'=>100,'caloriesKcal'=>351,'carbsG'=>65,'proteinG'=>9,'fatG'=>6];
        $this->mockGemini(['items'=>[$item]]);
        $this->postJson('/api/nutrition/scan-photo',['imageBase64'=>'YWJj','label'=>true])
            ->assertOk()->assertJsonPath('items.0.caloriesKcal',351);
        Http::assertSent(fn($r)=>str_contains($r->data()['contents'][0]['parts'][0]['text'],'nutrition facts panel'));
        config(['gymup.gemini_api_key'=>'']);
        $this->postJson('/api/nutrition/scan-photo',['imageBase64'=>'YWJj','label'=>true,'mealHint'=>'egg'])
            ->assertOk()->assertJsonPath('mode','NO_MATCH')->assertJsonCount(0,'items');
        $this->postJson('/api/nutrition/scan-photo',['label'=>true])->assertUnprocessable();
    }

    public function test_photo_partial_results_and_confidence(): void
    {
        $valid=['name'=>'Egg','grams'=>50,'unitLabel'=>'1 egg','certainty'=>'LOW','caloriesKcal'=>78,'proteinG'=>6,'carbsG'=>1,'fatG'=>5];
        $this->mockGemini(['items'=>[$valid,['grams'=>-5]+$valid,['grams'=>2]+$valid],'unmatched'=>['Stew',42]]);
        $this->postJson('/api/nutrition/scan-photo',['imageBase64'=>'YWJj'])->assertOk()
            ->assertJsonCount(1,'items')->assertJsonPath('partial',true)
            ->assertJsonPath('items.0.certainty','LOW')->assertJsonPath('unmatched',['Stew']);
    }

    public function test_coach_keeps_effort_private_and_rejects_unknown_values(): void
    {
        $this->member();
        $log=fn($effort)=>$this->postJson('/api/workouts',['title'=>'Rounds','durationMin'=>10,
            'setLog'=>[['exercise'=>'Bench press','reps'=>6,'effort'=>$effort]]]);
        $log('Other')->assertUnprocessable();
        $log('Hard')->assertCreated();
        $this->getJson('/api/feed')->assertJsonFragment(['effort'=>'Hard']);
        $this->mockGemini(['intent'=>'session','area'=>'Upper body','pace'=>'Light','exercises'=>['unknown'],'minutes'=>120]);
        $this->postJson('/api/update',['op'=>'workout_preferences','request'=>'Light upper body'])
            ->assertOk()->assertExactJson(['preferences'=>['intent'=>'session','area'=>'Upper body','pace'=>'Light']]);
        Http::assertSent(fn($r)=>!str_contains(json_encode($r->data()),'Rounds'));
    }
}
