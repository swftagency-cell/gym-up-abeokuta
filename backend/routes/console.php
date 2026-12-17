<?php

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('gymup:seed-if-empty', function () {
    if (User::count() === 0) {
        $this->info('Empty database detected — seeding initial Gym Up Abeokuta pilot data...');
        $this->call('db:seed', ['--class' => DatabaseSeeder::class, '--force' => true]);
        $this->info('Gym Up initial seed complete.');
    } else {
        $this->info('Database already seeded ('.User::count().' users) — skipping seed.');
    }
})->purpose('Seed initial Gym Up Abeokuta data only when database is empty');
