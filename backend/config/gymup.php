<?php

return [
    'session_secret' => env('GYMUP_SESSION_SECRET', 'gym-up-abeokuta-pilot-dev-secret-change-in-prod'),
    'session_cookie' => 'gymup_session',
    'session_days' => 14,

    // Keep demo fallback for legacy standalone API tests; /api/feed uses explicit cookie detection
    // so Guest mode and Signed-in mode in the ChatGPT UI both work naturally.
    'demo_fallback' => (bool) env('GYMUP_DEMO_FALLBACK', true),
    'show_demo_roster' => (bool) env('GYMUP_SHOW_DEMO_ROSTER', true),
    'demo_email' => 'femi@gymup.ng',
    'demo_accounts' => [
        'femi@gymup.ng',
        'ada@gymup.ng',
        'wale@gymup.ng',
        'forge@gymup.ng',
        'staff@olumostrength.ng',
        'coach.kemi@gymup.ng',
        'ops@gymup.ng',
    ],

    'gemini_api_key' => env('GEMINI_API_KEY', ''),
    'gemini_model' => env('GEMINI_MODEL', 'gemini-2.5-flash'),

    'features' => [
        'liveCheckout' => (bool) env('FEATURE_LIVE_CHECKOUT', false),
        'aiMealScan' => (bool) env('FEATURE_AI_MEAL_SCAN', true),
        'rewards' => (bool) env('FEATURE_REWARDS', true),
        'creatorCommerce' => (bool) env('FEATURE_CREATOR_COMMERCE', true),
    ],

    'paystack' => [
        'secret_key' => env('PAYSTACK_SECRET_KEY', ''),
        'webhook_secret' => env('PAYSTACK_WEBHOOK_SECRET', ''),
    ],
];
