<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Gym Up core schema — Blueprint Section 15 (Data and Access).
 * Money is stored in integer kobo; timestamps in UTC, displayed in Africa/Lagos.
 */
return new class extends Migration
{
    public function up(): void
    {
        // ---------- Gyms ----------
        Schema::create('gyms', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('slug')->unique();
            $table->string('name');
            $table->string('area');
            $table->string('address');
            $table->string('manager_name');
            $table->string('manager_contact');
            $table->string('opening_hours');
            $table->json('equipment');
            $table->json('amenities');
            $table->string('women_only_sessions')->nullable();
            $table->string('accessibility_notes')->nullable();
            $table->boolean('beginner_induction')->default(true);
            $table->text('cancellation_terms');
            $table->text('description');
            $table->boolean('is_verified')->default(true);
            $table->boolean('is_closed')->default(false);
            $table->timestamp('verified_at')->nullable();
            $table->timestamps();
        });

        Schema::create('membership_plans', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('gym_id')->constrained()->cascadeOnDelete();
            $table->string('name');
            $table->unsignedInteger('duration_days')->default(30);
            $table->unsignedInteger('price_kobo');
            $table->unsignedInteger('joining_fee_kobo')->default(0);
            $table->string('access_restrictions')->default('Full access during published opening hours');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        // ---------- Identity ----------
        Schema::create('users', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('email')->unique();
            $table->string('password');
            $table->string('display_name');
            $table->string('role')->default('MEMBER'); // MEMBER | GYM_STAFF | CREATOR | OPERATOR
            $table->string('area')->default('Kuto, Abeokuta');
            $table->string('primary_goal')->default('Build consistent training habits');
            $table->unsignedTinyInteger('weekly_session_goal')->default(3);
            $table->unsignedInteger('daily_calorie_goal')->nullable(); // optional, user-chosen
            $table->unsignedInteger('daily_protein_goal_g')->nullable();
            $table->string('default_visibility')->default('PRIVATE');
            $table->string('quiet_hours_start')->default('21:00');
            $table->string('quiet_hours_end')->default('07:00');
            $table->boolean('workout_reminders')->default(true);
            $table->boolean('crew_digests')->default(true);
            $table->boolean('is_adult_confirmed')->default(true);
            $table->boolean('marketing_consent')->default(false);
            $table->boolean('research_consent')->default(true);
            $table->boolean('comeback_mode_active')->default(false);
            $table->timestamp('deletion_requested_at')->nullable();
            $table->foreignUlid('staff_gym_id')->nullable()->constrained('gyms')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('consent_records', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained()->cascadeOnDelete();
            $table->string('consent_type');
            $table->boolean('granted');
            $table->string('version')->default('1.0');
            $table->timestamps();
        });

        // ---------- Visits & Access ----------
        Schema::create('visit_requests', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained()->cascadeOnDelete();
            $table->foreignUlid('gym_id')->constrained()->cascadeOnDelete();
            $table->foreignUlid('plan_id')->nullable()->constrained('membership_plans')->nullOnDelete();
            $table->string('preferred_date');
            $table->string('note')->nullable();
            $table->string('status')->default('PENDING'); // PENDING | CONFIRMED | VISITED | CANCELLED
            $table->timestamps();
        });

        Schema::create('entitlements', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained()->cascadeOnDelete();
            $table->foreignUlid('gym_id')->constrained()->cascadeOnDelete();
            $table->string('plan_name_snapshot');
            $table->unsignedInteger('price_kobo_snapshot');
            $table->text('terms_snapshot');
            $table->string('status')->default('ACTIVE'); // ACTIVE | EXPIRED | PENDING_PAYMENT | REVOKED
            $table->timestamp('start_at');
            $table->timestamp('end_at');
            $table->string('qr_token')->unique();
            $table->timestamp('qr_expires_at');
            $table->string('order_id', 26)->nullable();
            $table->timestamps();
        });

        // ---------- Progress ----------
        Schema::create('workout_sessions', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained()->cascadeOnDelete();
            $table->string('title');
            $table->string('category')->default('Strength');
            $table->unsignedSmallInteger('duration_min');
            $table->text('note')->nullable();
            $table->timestamp('performed_at')->index();
            $table->string('visibility')->default('PRIVATE');
            $table->string('source')->default('SELF_REPORTED'); // SELF_REPORTED | GYM_CONFIRMED
            $table->string('client_idempotency_key')->nullable()->unique();
            $table->softDeletes();
            $table->timestamps();
        });

        Schema::create('milestones', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained()->cascadeOnDelete();
            $table->string('code');
            $table->string('title');
            $table->string('description');
            $table->timestamp('achieved_at');
            $table->timestamps();
            $table->unique(['user_id', 'code']);
        });

        // ---------- Nutrition: Scan & Track My Calories ----------
        Schema::create('food_items', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('name');
            $table->string('local_aliases')->default('');
            $table->string('category')->index();
            $table->string('barcode')->nullable()->unique();
            $table->string('serving_label');
            $table->unsignedInteger('serving_grams');
            $table->unsignedInteger('calories_kcal');
            $table->float('protein_g');
            $table->float('carbs_g');
            $table->float('fat_g');
            $table->string('affordability_tag')->default('Budget-friendly');
            $table->text('substitutions')->nullable();
            $table->boolean('is_reviewed')->default(true);
            $table->timestamps();
        });

        Schema::create('meal_logs', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained()->cascadeOnDelete();
            $table->string('meal_type'); // BREAKFAST | LUNCH | DINNER | SNACK
            $table->timestamp('logged_at')->index();
            $table->string('source'); // AI_PHOTO | BARCODE | LOCAL_LIBRARY | MANUAL
            $table->unsignedInteger('total_calories_kcal');
            $table->float('total_protein_g');
            $table->float('total_carbs_g');
            $table->float('total_fat_g');
            $table->string('ai_confidence')->nullable();
            $table->boolean('user_confirmed')->default(true);
            $table->string('note')->nullable();
            $table->string('visibility')->default('PRIVATE'); // always private by default
            $table->softDeletes();
            $table->timestamps();
        });

        Schema::create('meal_log_items', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('meal_log_id')->constrained()->cascadeOnDelete();
            $table->foreignUlid('food_item_id')->nullable()->constrained()->nullOnDelete();
            $table->string('name');
            $table->float('quantity')->default(1);
            $table->string('unit_label');
            $table->unsignedInteger('calories_kcal');
            $table->float('protein_g');
            $table->float('carbs_g');
            $table->float('fat_g');
            $table->timestamps();
        });

        // ---------- Community ----------
        Schema::create('crews', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('slug')->unique();
            $table->string('name');
            $table->text('description');
            $table->string('type')->default('GYM_CREW'); // GYM_CREW | FRIEND_CREW
            $table->foreignUlid('gym_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignUlid('host_id')->constrained('users');
            $table->text('rules');
            $table->boolean('is_private')->default(false);
            $table->timestamps();
        });

        Schema::create('crew_memberships', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('crew_id')->constrained()->cascadeOnDelete();
            $table->foreignUlid('user_id')->constrained()->cascadeOnDelete();
            $table->string('role')->default('MEMBER'); // MEMBER | HOST | STAFF
            $table->string('status')->default('ACTIVE'); // ACTIVE | MUTED | LEFT | REVOKED
            $table->timestamp('joined_at');
            $table->timestamps();
            $table->unique(['crew_id', 'user_id']);
        });

        Schema::create('crew_posts', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('crew_id')->constrained()->cascadeOnDelete();
            $table->foreignUlid('author_id')->constrained('users')->cascadeOnDelete();
            $table->string('type')->default('POST'); // POST | ANNOUNCEMENT | MOMENT | EVENT
            $table->string('title')->nullable();
            $table->text('body');
            $table->foreignUlid('workout_id')->nullable()->constrained('workout_sessions')->nullOnDelete();
            $table->unsignedInteger('encouragement_count')->default(0);
            $table->boolean('is_pinned')->default(false);
            $table->boolean('is_hidden')->default(false);
            $table->timestamps();
        });

        Schema::create('crew_comments', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('post_id')->constrained('crew_posts')->cascadeOnDelete();
            $table->foreignUlid('author_id')->constrained('users')->cascadeOnDelete();
            $table->text('body');
            $table->boolean('is_hidden')->default(false);
            $table->timestamps();
        });

        Schema::create('moderation_reports', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('reporter_id')->constrained('users')->cascadeOnDelete();
            $table->string('target_type'); // POST | COMMENT | USER | PROGRAM
            $table->string('target_id', 26);
            $table->text('reason');
            $table->string('severity')->default('ROUTINE'); // ROUTINE | FINANCIAL_OR_SAFETY | CRITICAL
            $table->string('status')->default('OPEN'); // OPEN | TRIAGED | RESOLVED | DISMISSED
            $table->text('resolution_note')->nullable();
            $table->timestamps();
        });

        Schema::create('user_blocks', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('blocker_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUlid('blocked_user_id')->constrained('users')->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['blocker_id', 'blocked_user_id']);
        });

        // ---------- Challenges & Rewards ----------
        Schema::create('challenges', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('slug')->unique();
            $table->string('title');
            $table->text('description');
            $table->timestamp('start_date');
            $table->timestamp('end_date');
            $table->text('rules');
            $table->unsignedInteger('min_cohort_per_gym')->default(15);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('challenge_enrollments', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('challenge_id')->constrained()->cascadeOnDelete();
            $table->foreignUlid('user_id')->constrained()->cascadeOnDelete();
            $table->foreignUlid('gym_id')->nullable()->constrained()->nullOnDelete();
            $table->unsignedTinyInteger('weekly_goal_snapshot');
            $table->timestamp('joined_at');
            $table->timestamps();
            $table->unique(['challenge_id', 'user_id']);
        });

        // Non-cash XP: append-only ledger with versioned rules and auditable reversals.
        Schema::create('xp_entries', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained()->cascadeOnDelete();
            $table->integer('amount');
            $table->string('rule_version')->default('v1');
            $table->string('source_event_type'); // WORKOUT_LOGGED | WEEKLY_GOAL | MEAL_LOG_DAILY | REVERSAL
            $table->string('source_event_id');
            $table->string('note');
            $table->timestamps();
            $table->unique(['source_event_type', 'source_event_id', 'rule_version']);
        });

        // Merchant-funded offers: strictly separate from XP (Blueprint p.14).
        Schema::create('merchant_offers', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->string('merchant_name');
            $table->string('title');
            $table->text('description');
            $table->string('discount_label');
            $table->unsignedInteger('min_spend_kobo')->default(0);
            $table->unsignedInteger('total_stock');
            $table->unsignedInteger('claimed_count')->default(0);
            $table->timestamp('expires_at');
            $table->text('terms');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('offer_claims', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('offer_id')->constrained('merchant_offers')->cascadeOnDelete();
            $table->foreignUlid('user_id')->constrained()->cascadeOnDelete();
            $table->string('claim_code')->unique();
            $table->string('status')->default('CLAIMED'); // CLAIMED | REDEEMED | EXPIRED
            $table->timestamp('claimed_at');
            $table->timestamp('redeemed_at')->nullable();
            $table->timestamps();
            $table->unique(['offer_id', 'user_id']);
        });

        // ---------- Creators & Commerce ----------
        Schema::create('creator_profiles', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('display_name');
            $table->string('area')->default('Abeokuta, Ogun State');
            $table->text('bio');
            $table->string('area_of_practice');
            $table->boolean('identity_verified')->default(true);
            $table->string('qualifications_checked'); // kept separate from identity_verified
            $table->text('qualification_note');
            $table->string('sample_tip_title');
            $table->text('sample_tip_body');
            $table->timestamps();
        });

        Schema::create('creator_programs', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('creator_id')->constrained('creator_profiles')->cascadeOnDelete();
            $table->string('title');
            $table->text('summary');
            $table->string('audience');
            $table->string('prerequisites');
            $table->unsignedSmallInteger('duration_weeks');
            $table->string('equipment_needed');
            $table->string('delivery_format')->default('Manual pilot delivery + weekly check-in');
            $table->string('access_period')->default('90 days');
            $table->string('support_promise')->default('Replies within 24 hours (Mon-Sat)');
            $table->unsignedInteger('price_kobo');
            $table->text('refund_policy');
            $table->string('version_date')->default('2026-10-15');
            $table->text('allergen_disclaimer')->nullable();
            $table->boolean('is_nutrition_related')->default(false);
            $table->json('sample_preview');
            $table->boolean('is_approved')->default(true);
            $table->boolean('is_published')->default(true);
            $table->timestamps();
        });

        Schema::create('orders', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained()->cascadeOnDelete();
            $table->string('kind'); // MEMBERSHIP | CREATOR_PROGRAM
            $table->foreignUlid('gym_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignUlid('plan_id')->nullable()->constrained('membership_plans')->nullOnDelete();
            $table->foreignUlid('program_id')->nullable()->constrained('creator_programs')->nullOnDelete();
            $table->unsignedInteger('amount_kobo');
            $table->string('currency', 3)->default('NGN');
            $table->string('status')->default('PENDING'); // PENDING | PAID | FAILED | REFUND_REQUESTED | REFUNDED
            $table->string('provider_ref')->unique();
            $table->json('price_snapshot');
            $table->string('idempotency_key')->unique();
            $table->timestamps();
        });

        Schema::create('audit_events', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('action');
            $table->string('target_type');
            $table->string('target_id');
            $table->json('metadata')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        foreach ([
            'audit_events', 'orders', 'creator_programs', 'creator_profiles',
            'offer_claims', 'merchant_offers', 'xp_entries', 'challenge_enrollments', 'challenges',
            'user_blocks', 'moderation_reports', 'crew_comments', 'crew_posts', 'crew_memberships', 'crews',
            'meal_log_items', 'meal_logs', 'food_items', 'milestones', 'workout_sessions',
            'entitlements', 'visit_requests', 'consent_records', 'users', 'membership_plans', 'gyms',
        ] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
