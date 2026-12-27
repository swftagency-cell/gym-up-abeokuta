<?php

use App\Models\User;
use App\Support\MemberProgress;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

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

Artisan::command('gymup:import-snapshot {file} {--commit}', function () {
    $file = realpath($this->argument('file'));
    if (! $file || ! is_file($file) || DB::connection()->getDriverName() !== 'pgsql') {
        $this->error('Supply a SQLite backup and an empty, migrated PostgreSQL destination.');

        return 1;
    }
    $source = new PDO('sqlite:'.$file);
    $source->exec('PRAGMA query_only=ON');
    if ($source->query('PRAGMA integrity_check')->fetchColumn() !== 'ok' || $source->query('PRAGMA foreign_key_check')->fetch()) {
        $this->error('Backup failed integrity checks.');

        return 1;
    }
    $tables = explode(' ', 'gyms membership_plans users consent_records visit_requests entitlements workout_sessions milestones food_items meal_logs meal_log_items crews crew_memberships crew_posts crew_comments moderation_reports user_blocks challenges challenge_enrollments xp_entries merchant_offers offer_claims creator_profiles creator_programs orders audit_events hub_pictures hub_members hub_items hub_posts hub_comments hub_links hub_orders hub_messages user_app_states');
    DB::beginTransaction();
    $table = 'preflight';
    try {
        foreach ($tables as $table) {
            if (DB::table($table)->exists()) {
                throw new RuntimeException('Destination contains data.');
            }
        }
        foreach ($tables as $table) {
            $columns = Schema::getColumnListing($table);
            $count = 0;
            foreach ($source->query('SELECT * FROM "'.$table.'"', PDO::FETCH_ASSOC) as $row) {
                if (array_diff(array_keys($row), $columns)) {
                    throw new RuntimeException('Unexpected columns.');
                }
                if ($table === 'user_app_states') {
                    $snapshot = json_decode($row['state_json'], true, 512, JSON_THROW_ON_ERROR);
                    $row['state_json'] = json_encode(MemberProgress::preferences($snapshot), JSON_THROW_ON_ERROR);
                }
                DB::table($table)->insert($row);
                $count++;
            }
            if (DB::table($table)->count() !== $count) {
                throw new RuntimeException('Count mismatch.');
            }
            $this->line($table.' '.$count);
        }
        if ($this->option('commit')) {
            DB::commit();
            $this->info('Import committed.');
        } else {
            DB::rollBack();
            $this->info('Dry run passed. Destination unchanged.');
        }
    } catch (Throwable $e) {
        DB::rollBack();
        $this->error('Import stopped at '.$table.'. Destination unchanged. Check schema, values and empty target. Code '.$e->getCode());

        return 1;
    }

    return 0;
})->purpose('Check a SQLite snapshot against an empty PostgreSQL database. Pass --commit to import.');

Artisan::command('gymup:check-runtime', function () {
    try {
        if (DB::connection()->getDriverName() !== 'pgsql' || DB::scalar('select current_schema()') !== 'gymup') {
            throw new RuntimeException('Wrong target');
        }
        $local = collect(glob(database_path('migrations/*.php')))->map(fn ($path) => basename($path, '.php'));
        if ($local->diff(DB::table('migrations')->pluck('migration'))->isNotEmpty()) {
            throw new RuntimeException('Pending schema changes');
        }
        if ((int) DB::scalar("select count(*) from pg_tables where schemaname='gymup' and rowsecurity") < 43 ||
            ! DB::table('food_items')->exists() ||
            ! DB::scalar("select has_table_privilege(current_user,'gymup.users','insert')") ||
            DB::scalar("select has_schema_privilege(current_user,'gymup','create')")) {
            throw new RuntimeException('Unexpected privileges or empty catalogue');
        }
        $this->info('Gym Up database ready.');
        return 0;
    } catch (Throwable $e) {
        $this->error('Gym Up database check failed. Verify the session pooler, runtime role, schema and migration history.');
        return 1;
    }
})->purpose('Check the private PostgreSQL schema before starting the web service');

Artisan::command('gymup:reminders', function () {
    app(\App\Services\ReminderService::class)->tick();
})->purpose('Dispatch opt-in reminders for current device sessions');
