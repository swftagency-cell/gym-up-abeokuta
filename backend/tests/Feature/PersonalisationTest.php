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
}
