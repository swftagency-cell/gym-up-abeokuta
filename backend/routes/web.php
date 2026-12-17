<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    $spa = public_path('spa.html');
    if (file_exists($spa)) {
        return response()->file($spa, ['Content-Type' => 'text/html; charset=UTF-8']);
    }

    return response()->json([
        'ok' => true,
        'service' => 'gym-up-php-backend',
        'hint' => 'Run npm run build:spa to bundle the React UI into backend/public.',
    ]);
});
