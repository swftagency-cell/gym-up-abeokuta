<?php

use App\Http\Controllers\Api\AccountController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\ChatGptHubController;
use App\Http\Controllers\Api\CreatorController;
use App\Http\Controllers\Api\CrewController;
use App\Http\Controllers\Api\GymController;
use App\Http\Controllers\Api\NutritionController;
use App\Http\Controllers\Api\OfferController;
use App\Http\Controllers\Api\OpsController;
use App\Http\Controllers\Api\PaystackWebhookController;
use App\Http\Controllers\Api\StaffController;
use App\Http\Controllers\Api\TestCheckoutController;
use App\Http\Controllers\Api\WorkoutController;
use Illuminate\Support\Facades\Route;

Route::get('/health', function () {
    $ready = \Illuminate\Support\Facades\DB::table('food_items')->exists();
    return response()->json([
        'ok' => $ready,
        'storage' => config('database.default'),
        'service' => 'gym-up-php-backend',
        'framework' => 'Laravel '.app()->version(),
        'php' => PHP_VERSION,
        'timezone' => 'Africa/Lagos',
        'geminiConfigured' => trim((string) config('gymup.gemini_api_key', '')) !== '',
    ], $ready ? 200 : 503);
});

// ChatGPT UI Hub, Marketplace, Community, Pictures & Personal State Sync
Route::get('/discussion', [ChatGptHubController::class, 'discussion']);
Route::get('/feed', [ChatGptHubController::class, 'feed']);
Route::post('/update', [ChatGptHubController::class, 'update']);
Route::get('/coach-clip/{id}', [ChatGptHubController::class, 'showClip']);
Route::get('/picture/{id}', [ChatGptHubController::class, 'picture']);

// Identity & Session
Route::get('/auth/me', [AuthController::class, 'me']);
Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:12,1');
Route::post('/auth/register', [AuthController::class, 'register'])->middleware('throttle:6,1');
Route::post('/auth/forgot', [AuthController::class, 'forgot'])->middleware('throttle:4,1');
Route::post('/auth/recover', [AuthController::class, 'recover'])->middleware('throttle:8,1');
Route::post('/auth/logout', [AuthController::class, 'logout']);

// Account, Privacy & NDPA 2023 Data Export
Route::patch('/account', [AccountController::class, 'update']);
Route::get('/account/export', [AccountController::class, 'export']);

// Progress: Workouts & XP
Route::get('/workouts', [WorkoutController::class, 'index']);
Route::post('/workouts', [WorkoutController::class, 'store']);
Route::delete('/workouts/{id}', [WorkoutController::class, 'destroy']);

// Scan & Track My Calories (AI Photo + Barcode + Nigerian Food Library + Private Logs)
Route::get('/nutrition/foods', [NutritionController::class, 'foods']);
Route::post('/nutrition/scan-photo', [NutritionController::class, 'scanPhoto'])->middleware('throttle:30,1');
Route::get('/nutrition/scan-barcode', [NutritionController::class, 'scanBarcode']);
Route::get('/nutrition/meals', [NutritionController::class, 'indexMeals']);
Route::post('/nutrition/meals', [NutritionController::class, 'storeMeal']);
Route::delete('/nutrition/meals/{id}', [NutritionController::class, 'destroyMeal']);

// Gyms & Staff Desk
Route::get('/gyms', [GymController::class, 'index']);
Route::get('/gyms/staff', [StaffController::class, 'show']);
Route::patch('/gyms/staff', [StaffController::class, 'update']);
Route::post('/gyms/{slug}/visit', [GymController::class, 'requestVisit']);

// Crews, Challenges & Funded Offers
Route::get('/crews', [CrewController::class, 'index']);
Route::post('/crews', [CrewController::class, 'action']);
Route::post('/challenges/join', [CrewController::class, 'joinChallenge']);
Route::get('/offers', [OfferController::class, 'index']);
Route::post('/offers', [OfferController::class, 'claim']);

// Creators & Commerce
Route::get('/creators', [CreatorController::class, 'index']);
Route::post('/creators', [CreatorController::class, 'createOrder']);
Route::post('/webhooks/paystack', [PaystackWebhookController::class, 'handle']);

// Pilot Operations & Audit
Route::get('/ops', [OpsController::class, 'index']);
Route::patch('/ops', [OpsController::class, 'update']);

Route::post('/checkout/{id}', [TestCheckoutController::class, 'start'])->middleware('throttle:10,1');
Route::post('/checkout/{id}/verify', [TestCheckoutController::class, 'verify'])->middleware('throttle:12,1');
