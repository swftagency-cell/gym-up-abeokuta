<?php

return [
    'session_secret' => env('GYMUP_SESSION_SECRET', 'gym-up-abeokuta-pilot-dev-secret-change-in-prod'),
    'session_cookie' => 'gymup_session',
    'session_days' => 14,

    'show_demo_roster' => env('APP_ENV') === 'local' && (bool) env('GYMUP_SHOW_DEMO_ROSTER', false),
    'recovery' => (bool) env('GYMUP_MAIL_READY', false) && !in_array(env('MAIL_MAILER','log'), ['log','array'])
        && (env('MAIL_MAILER') !== 'resend' || (filled(env('RESEND_API_KEY')) && filter_var(env('MAIL_FROM_ADDRESS'), FILTER_VALIDATE_EMAIL))),
    'demo_accounts' => [
        'femi@gymup.ng',
        'ada@gymup.ng',
        'wale@gymup.ng',
        'forge@gymup.ng',
        'staff@olumostrength.ng',
        'coach.seyi@gymup.ng',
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

    'require_test_checkout' => (bool) env('GYMUP_REQUIRE_TEST_CHECKOUT', true),
    'paystack' => [
        'secret_key' => env('PAYSTACK_SECRET_KEY', ''),
        'webhook_secret' => env('PAYSTACK_WEBHOOK_SECRET', ''),
    ],
];
