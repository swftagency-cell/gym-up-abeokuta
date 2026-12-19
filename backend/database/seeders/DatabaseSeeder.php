<?php

namespace Database\Seeders;

use App\Models\Challenge;
use App\Models\ChallengeEnrollment;
use App\Models\CreatorProfile;
use App\Models\CreatorProgram;
use App\Models\Crew;
use App\Models\CrewMembership;
use App\Models\CrewPost;
use App\Models\Entitlement;
use App\Models\FoodItem;
use App\Models\Gym;
use App\Models\MealLog;
use App\Models\MembershipPlan;
use App\Models\MerchantOffer;
use App\Models\Milestone;
use App\Models\User;
use App\Models\WorkoutSession;
use App\Models\XpEntry;
use App\Support\SessionToken;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(FoodCatalogueSeeder::class);
        if (!app()->environment(['local','testing'])) return;

        // 2. Seed 3 Verified Abeokuta Pilot Gyms
        $gymCatalog = [
            [
                'slug' => 'olumo-strength-house-kuto',
                'name' => 'Olumo Strength House (Pilot Partner)',
                'area' => 'Kuto, Abeokuta',
                'address' => 'Plot 14, Abiola Way, near Kuto Roundabout, Abeokuta',
                'manager_name' => 'Tunde Adeyemi',
                'manager_contact' => '+234 803 555 0141',
                'opening_hours' => 'Mon–Sat 6:00 AM – 9:00 PM · Sun 2:00 PM – 7:00 PM',
                'equipment' => ['Squat Racks (3)', 'Olympic Barbells & Plates', 'Dumbbells 2.5–45 kg', 'Cable Crossover', 'Treadmills & Rowers', 'Kettlebells'],
                'amenities' => ['Free Beginner Induction', 'Lockers & Changing Room', 'Backup Generator', 'Water Refill Station'],
                'women_only_sessions' => 'Tue & Thu 9:00 AM – 11:00 AM',
                'accessibility_notes' => 'Ground-floor main strength hall with step-free entrance',
                'beginner_induction' => true,
                'cancellation_terms' => 'Cancel renewal anytime before period end. Unused 30-day passes eligible for review/refund within 48 hours of purchase if unvisited (FCCPA-aligned).',
                'description' => 'Community-first strength and conditioning gym in Kuto with welcoming coaches, clear beginner orientation, and reliable evening power.',
                'plans' => [
                    ['name' => 'Monthly Full Access', 'duration_days' => 30, 'price_kobo' => 2000000, 'joining_fee_kobo' => 200000, 'access_restrictions' => 'Full access during all published opening hours'],
                    ['name' => 'Student / Off-Peak Monthly', 'duration_days' => 30, 'price_kobo' => 1350000, 'joining_fee_kobo' => 0, 'access_restrictions' => 'Mon–Fri 9:00 AM – 4:00 PM only'],
                    ['name' => 'First-Visit Trial Day Pass', 'duration_days' => 1, 'price_kobo' => 250000, 'joining_fee_kobo' => 0, 'access_restrictions' => 'Single visit + 20-minute beginner orientation'],
                ],
            ],
            [
                'slug' => 'rockcity-movement-ibara-gra',
                'name' => 'RockCity Movement Studio (Pilot Partner)',
                'area' => 'Ibara GRA, Abeokuta',
                'address' => '22 Quarry Road Extension, Ibara GRA, Abeokuta',
                'manager_name' => 'Amina Balogun',
                'manager_contact' => '+234 809 555 0188',
                'opening_hours' => 'Mon–Sat 5:30 AM – 8:30 PM · Sun Closed',
                'equipment' => ['Functional Turf', 'Dumbbells 2–35 kg', 'Assault Bikes & Treadmills', 'Smith Machine', 'Resistance Bands & Mats', 'Pull-Up Rig'],
                'amenities' => ['Air-Conditioned Studio', 'Showers & Towels', 'Saturday Group Conditioning', 'Dedicated Parking'],
                'women_only_sessions' => 'Mon, Wed, Fri 10:00 AM – 12:00 PM',
                'accessibility_notes' => 'Wide ground-floor studio doors and seated mobility equipment',
                'beginner_induction' => true,
                'cancellation_terms' => 'No lock-in contract. Refunds handled within 3 business days for verified service issues.',
                'description' => 'Bright, air-conditioned functional fitness and cardio studio in Ibara GRA known for supportive Saturday group sessions and beginner-friendly coaching.',
                'plans' => [
                    ['name' => 'Monthly Unlimited + Classes', 'duration_days' => 30, 'price_kobo' => 2500000, 'joining_fee_kobo' => 0, 'access_restrictions' => 'Includes gym floor and all scheduled group classes'],
                    ['name' => '10-Visit Flex Pack', 'duration_days' => 60, 'price_kobo' => 1800000, 'joining_fee_kobo' => 0, 'access_restrictions' => 'Valid for 60 days from first check-in'],
                ],
            ],
            [
                'slug' => 'gateway-iron-panseke',
                'name' => 'Gateway Iron & Fitness (Pilot Partner)',
                'area' => 'Panseke, Abeokuta',
                'address' => '1st Floor, Panseke Plaza, Lalubu Street, Abeokuta',
                'manager_name' => 'Chinedu Okafor',
                'manager_contact' => '+234 812 555 0194',
                'opening_hours' => 'Mon–Sat 6:00 AM – 9:30 PM · Sun 3:00 PM – 7:00 PM',
                'equipment' => ['Heavy Dumbbells up to 50 kg', 'Bench Press Stations (3)', 'Leg Press & Hack Squat', 'Lat Pulldown & Seated Row', 'Spin Bikes'],
                'amenities' => ['Budget-Friendly Rates', 'Community Notice Board', 'Changing Area', 'Evening Coach on Floor'],
                'women_only_sessions' => null,
                'accessibility_notes' => '1st floor via staircase; call front desk for orientation assistance',
                'beginner_induction' => true,
                'cancellation_terms' => 'Monthly pass valid for 30 calendar days in Africa/Lagos time. Disputed visits resolved with manager.',
                'description' => 'No-nonsense neighborhood lifting gym in Panseke popular with university students, working professionals, and regular lifters.',
                'plans' => [
                    ['name' => 'Standard Monthly', 'duration_days' => 30, 'price_kobo' => 1500000, 'joining_fee_kobo' => 100000, 'access_restrictions' => 'Full equipment access Mon–Sun'],
                    ['name' => 'Weekly Consistency Pass', 'duration_days' => 7, 'price_kobo' => 500000, 'joining_fee_kobo' => 0, 'access_restrictions' => '7 consecutive days from activation'],
                ],
            ],
        ];

        $seededGyms = [];
        foreach ($gymCatalog as $g) {
            $plans = $g['plans'];
            unset($g['plans']);
            $gym = Gym::updateOrCreate(
                ['slug' => $g['slug']],
                array_merge($g, ['verified_at' => now()])
            );
            if ($gym->plans()->count() === 0) {
                foreach ($plans as $plan) {
                    MembershipPlan::create(array_merge($plan, ['gym_id' => $gym->id]));
                }
            }
            $seededGyms[$gym->slug] = $gym;
        }

        $pw = Hash::make('gymup2026');

        // 3. Seed Demo Accounts
        $member = User::firstOrCreate(
            ['email' => 'femi@gymup.ng'],
            [
                'password' => $pw,
                'display_name' => 'Femi Ogunleye',
                'role' => 'MEMBER',
                'area' => 'Kuto, Abeokuta',
                'primary_goal' => 'Train 3x/week & fuel consistently with local meals',
                'weekly_session_goal' => 3,
                'daily_calorie_goal' => 2200,
                'daily_protein_goal_g' => 130,
                'default_visibility' => 'PRIVATE',
            ]
        );

        $olumoGym = $seededGyms['olumo-strength-house-kuto'];

        $gymStaff = User::firstOrCreate(
            ['email' => 'staff@olumostrength.ng'],
            [
                'password' => $pw,
                'display_name' => 'Tunde Adeyemi (Olumo Staff)',
                'role' => 'GYM_STAFF',
                'area' => 'Kuto, Abeokuta',
                'primary_goal' => 'Support welcoming first visits for Kuto members',
                'staff_gym_id' => $olumoGym->id,
            ]
        );

        $creator1User = User::firstOrCreate(
            ['email' => 'coach.kemi@gymup.ng'],
            [
                'password' => $pw,
                'display_name' => 'Coach Kemi Adediran',
                'role' => 'CREATOR',
                'area' => 'Ibara GRA, Abeokuta',
                'primary_goal' => 'Help busy beginners build lasting strength',
            ]
        );

        $creator2User = User::firstOrCreate(
            ['email' => 'coach.seyi@gymup.ng'],
            [
                'password' => $pw,
                'display_name' => 'Seyi Ogunbiyi, RDN-Reviewed',
                'role' => 'CREATOR',
                'area' => 'Panseke, Abeokuta',
                'primary_goal' => 'Practical Nigerian meal structure without crash diets',
            ]
        );

        User::firstOrCreate(
            ['email' => 'ops@gymup.ng'],
            [
                'password' => $pw,
                'display_name' => 'Gym Up Pilot Ops',
                'role' => 'OPERATOR',
                'area' => 'Abeokuta',
                'primary_goal' => 'Keep trust, payments & moderation reliable',
            ]
        );

        // 4. Active Entitlement for Demo Member
        if (Entitlement::where('user_id', $member->id)->where('gym_id', $olumoGym->id)->doesntExist()) {
            Entitlement::create([
                'user_id' => $member->id,
                'gym_id' => $olumoGym->id,
                'plan_name_snapshot' => 'Monthly Full Access',
                'price_kobo_snapshot' => 2000000,
                'terms_snapshot' => '30 calendar days (Africa/Lagos). Pilot verified status.',
                'status' => 'ACTIVE',
                'start_at' => now()->subDays(6),
                'end_at' => now()->addDays(24),
                'qr_token' => SessionToken::shortToken('OLUMO'),
                'qr_expires_at' => now()->addMinutes(15),
            ]);
        }

        // 5. Sample Workouts & Non-Cash XP
        if (WorkoutSession::where('user_id', $member->id)->doesntExist()) {
            $w1 = WorkoutSession::create([
                'user_id' => $member->id,
                'title' => 'Back & Biceps — Foundations',
                'category' => 'Strength',
                'duration_min' => 48,
                'note' => 'Focused on controlled lat pulldowns and dumbbell rows. Felt strong after warm-up.',
                'performed_at' => now()->subDays(2),
                'visibility' => 'PRIVATE',
                'source' => 'SELF_REPORTED',
                'client_idempotency_key' => 'seed-workout-1',
            ]);
            $w2 = WorkoutSession::create([
                'user_id' => $member->id,
                'title' => 'Lower Body & Mobility',
                'category' => 'Strength',
                'duration_min' => 42,
                'note' => 'Goblet squats, Romanian deadlifts, 10 min hip mobility.',
                'performed_at' => now()->subDay(),
                'visibility' => 'PRIVATE',
                'source' => 'SELF_REPORTED',
                'client_idempotency_key' => 'seed-workout-2',
            ]);

            XpEntry::create([
                'user_id' => $member->id,
                'amount' => 50,
                'rule_version' => 'v1',
                'source_event_type' => 'WORKOUT_LOGGED',
                'source_event_id' => $w1->id,
                'note' => 'Completed planned session: Back & Biceps — Foundations',
            ]);
            XpEntry::create([
                'user_id' => $member->id,
                'amount' => 50,
                'rule_version' => 'v1',
                'source_event_type' => 'WORKOUT_LOGGED',
                'source_event_id' => $w2->id,
                'note' => 'Completed planned session: Lower Body & Mobility',
            ]);

            Milestone::firstOrCreate(
                ['user_id' => $member->id, 'code' => 'FIRST_REP'],
                [
                    'title' => 'First Rep',
                    'description' => 'Saved your very first workout on Gym Up.',
                    'achieved_at' => now(),
                ]
            );
        }

        // 6. Sample Today's Meal Log
        if (MealLog::where('user_id', $member->id)->doesntExist()) {
            $meal = MealLog::create([
                'user_id' => $member->id,
                'meal_type' => 'BREAKFAST',
                'logged_at' => now(),
                'source' => 'LOCAL_LIBRARY',
                'total_calories_kcal' => 440,
                'total_protein_g' => 24.5,
                'total_carbs_g' => 27.5,
                'total_fat_g' => 25.2,
                'user_confirmed' => true,
                'note' => 'Post-morning mobility fuel',
                'visibility' => 'PRIVATE',
            ]);

            $meal->items()->createMany([
                [
                    'name' => 'Moi-Moi (Steamed Bean Pudding)',
                    'quantity' => 1,
                    'unit_label' => '1 medium wrap (~160g)',
                    'calories_kcal' => 225,
                    'protein_g' => 11.5,
                    'carbs_g' => 24.0,
                    'fat_g' => 9.2,
                ],
                [
                    'name' => 'Omelette (2 Eggs, Peppers & Onions)',
                    'quantity' => 1,
                    'unit_label' => '2 eggs (~130g)',
                    'calories_kcal' => 215,
                    'protein_g' => 13.0,
                    'carbs_g' => 3.5,
                    'fat_g' => 16.0,
                ],
            ]);
        }

        // 7. Crews & Welcome Posts
        $gymCrew = Crew::firstOrCreate(
            ['slug' => 'olumo-strength-crew'],
            [
                'name' => 'Olumo Strength Crew (Kuto)',
                'description' => 'Official member crew for Olumo Strength House. Weekly schedules, beginner Q&A, and friendly accountability.',
                'type' => 'GYM_CREW',
                'gym_id' => $olumoGym->id,
                'host_id' => $gymStaff->id,
                'rules' => "1. Respect every fitness level. 2. No body shaming or unsolicited weight advice. 3. Never post someone else's photo without consent.",
                'is_private' => false,
            ]
        );

        $friendCrew = Crew::firstOrCreate(
            ['slug' => 'abeokuta-consistency-squad'],
            [
                'name' => 'Abeokuta Consistency Squad',
                'description' => 'Inclusive friend crew pursuing realistic weekly sessions together across Kuto, Ibara, and Panseke.',
                'type' => 'FRIEND_CREW',
                'host_id' => $member->id,
                'rules' => 'Celebrate showing up, rest days count as recovery, and encourage anyone returning after a break.',
                'is_private' => false,
            ]
        );

        foreach ([
            ['crew_id' => $gymCrew->id, 'user_id' => $gymStaff->id, 'role' => 'STAFF'],
            ['crew_id' => $gymCrew->id, 'user_id' => $member->id, 'role' => 'MEMBER'],
            ['crew_id' => $gymCrew->id, 'user_id' => $creator1User->id, 'role' => 'MEMBER'],
            ['crew_id' => $friendCrew->id, 'user_id' => $member->id, 'role' => 'HOST'],
            ['crew_id' => $friendCrew->id, 'user_id' => $creator2User->id, 'role' => 'MEMBER'],
        ] as $m) {
            CrewMembership::firstOrCreate(
                ['crew_id' => $m['crew_id'], 'user_id' => $m['user_id']],
                ['role' => $m['role'], 'status' => 'ACTIVE', 'joined_at' => now()]
            );
        }

        if (CrewPost::where('crew_id', $gymCrew->id)->doesntExist()) {
            CrewPost::create([
                'crew_id' => $gymCrew->id,
                'author_id' => $gymStaff->id,
                'type' => 'ANNOUNCEMENT',
                'title' => 'Welcome to Olumo Strength House on Gym Up!',
                'body' => 'New to strength training? Ask Tunde or any floor coach for your free 20-minute beginner induction. Generator runs automatically during evening peak hours (5–9 PM).',
                'is_pinned' => true,
                'encouragement_count' => 7,
            ]);
            CrewPost::create([
                'crew_id' => $gymCrew->id,
                'author_id' => $gymStaff->id,
                'type' => 'EVENT',
                'title' => 'Saturday 7:30 AM Community Mobility & Lifting Clinic',
                'body' => 'Open to all pilot members—bring water and a towel. We will cover squat depth, hinge mechanics, and how to pace a 45-minute session.',
                'encouragement_count' => 5,
            ]);
            CrewPost::create([
                'crew_id' => $friendCrew->id,
                'author_id' => $creator2User->id,
                'type' => 'POST',
                'title' => 'Quick tip on tracking Nigerian meals',
                'body' => 'If you are using Scan & Track Calories, remember that soups like Egusi vary a lot by oil quantity—review the AI portion estimate and adjust spoons to fit your plate!',
                'encouragement_count' => 4,
            ]);
        }

        // 8. 4-Week Consistency Challenge
        $challenge = Challenge::firstOrCreate(
            ['slug' => 'abeokuta-4-week-consistency'],
            [
                'title' => 'Abeokuta 4-Week Consistency Challenge',
                'description' => 'Choose a realistic weekly session goal (2–5 sessions/week). Consistency beats intensity—recovery days are respected and extra sessions are capped at your goal so everyone competes fairly.',
                'start_date' => now()->subDays(5),
                'end_date' => now()->addDays(23),
                'rules' => 'Score = % of enrolled participants hitting their own weekly goal. No entry fee or cash prize in the pilot. Minimum 15 enrolled members per gym for comparative ranking; smaller cohorts still participate.',
                'min_cohort_per_gym' => 15,
                'is_active' => true,
            ]
        );

        ChallengeEnrollment::firstOrCreate(
            ['challenge_id' => $challenge->id, 'user_id' => $member->id],
            [
                'gym_id' => $olumoGym->id,
                'weekly_goal_snapshot' => 3,
                'joined_at' => now(),
            ]
        );

        // 9. Merchant-Funded Offers
        if (MerchantOffer::count() === 0) {
            MerchantOffer::create([
                'merchant_name' => 'Olumo Strength House',
                'title' => "NGN 1,000 Off a Friend's Trial Day Pass",
                'description' => 'Funded by Olumo Strength House (30 vouchers max). Bring a friend for their first coached visit.',
                'discount_label' => 'NGN 1,000 OFF',
                'min_spend_kobo' => 250000,
                'total_stock' => 30,
                'claimed_count' => 4,
                'expires_at' => now()->addDays(30),
                'terms' => 'One voucher per member. Not redeemable for cash. Valid at Kuto branch during published hours.',
            ]);
            MerchantOffer::create([
                'merchant_name' => 'RockCity Active Wear (Abeokuta)',
                'title' => '15% Off Microfibre Gym Towel & Bottle Bundle',
                'description' => 'Limited pilot partner voucher for members participating in the 4-Week Consistency Challenge.',
                'discount_label' => '15% OFF',
                'min_spend_kobo' => 500000,
                'total_stock' => 20,
                'claimed_count' => 2,
                'expires_at' => now()->addDays(25),
                'terms' => 'Pickup in Ibara GRA or Kuto partner desk. Stock reserved on claim; expires after 7 days if unused.',
            ]);
        }

        // 10. Verified Creators & Approved Programs
        $cp1 = CreatorProfile::firstOrCreate(
            ['user_id' => $creator1User->id],
            [
                'display_name' => 'Coach Kemi Adediran',
                'area' => 'Ibara GRA, Abeokuta',
                'bio' => 'Strength & mobility coach helping busy Abeokuta beginners move confidently in 45-minute sessions.',
                'area_of_practice' => 'Beginner Strength & Conditioning',
                'identity_verified' => true,
                'qualifications_checked' => 'NASM-CPT certificate sighted (Oct 2026)',
                'qualification_note' => 'Identity verified separately from coaching credentials. Not a medical or physiotherapy service.',
                'sample_tip_title' => '3-Exercise Starter Warm-Up (6 Minutes)',
                'sample_tip_body' => "Before touching heavy weights: 10 bodyweight squats, 8 world's greatest stretches per side, and 12 banded pull-aparts. Your joints will thank you.",
            ]
        );

        $cp2 = CreatorProfile::firstOrCreate(
            ['user_id' => $creator2User->id],
            [
                'display_name' => 'Seyi Ogunbiyi',
                'area' => 'Panseke, Abeokuta',
                'bio' => 'Practical everyday Nigerian meal prep education—familiar ingredients, honest portions, and realistic market budgets.',
                'area_of_practice' => 'Practical Local Meal Education',
                'identity_verified' => true,
                'qualifications_checked' => 'B.Sc. Human Nutrition & Dietetics transcript sighted (Oct 2026)',
                'qualification_note' => 'General nutrition education only—not individualized clinical or medical nutrition therapy.',
                'sample_tip_title' => 'How to Balance an Abeokuta Lunch Plate',
                'sample_tip_body' => 'Keep your favorite foods (Jollof, Amala, Beans) and build around a palm-sized protein (fish, chicken, eggs, moi-moi) plus leafy vegetables like Efo or Ewedu.',
            ]
        );

        if (CreatorProgram::count() === 0) {
            CreatorProgram::create([
                'creator_id' => $cp1->id,
                'title' => '4-Week Beginner Gym Confidence Plan',
                'summary' => 'Three 45-minute full-body gym sessions per week mapped to standard Abeokuta gym equipment with alternatives.',
                'audience' => 'Adults new to the gym or returning after 6+ months away',
                'prerequisites' => 'Access to basic dumbbells, cables, or machines; comfortable exercising',
                'duration_weeks' => 4,
                'equipment_needed' => 'Dumbbells, bench, lat pulldown/cable (home alternatives included)',
                'delivery_format' => 'Structured weekly guide + manual pilot onboarding within 24h',
                'access_period' => '90 days',
                'support_promise' => 'Coach replies within 24 hours (Mon–Sat)',
                'price_kobo' => 1000000,
                'refund_policy' => 'Full refund within 7 days if you have not completed Week 2 or if delivery fails.',
                'version_date' => '2026-10-15',
                'is_nutrition_related' => false,
                'sample_preview' => [
                    'Week 1 Day 1: Goblet Squat (3x10), Dumbbell Bench Press (3x10), Seated Row (3x12)',
                    'Week 1 Day 2: Romanian Deadlift (3x10), Overhead Press (3x10), Plank (3x30s)',
                    'Built-in Comeback Adjustments for busy weeks',
                ],
            ]);

            CreatorProgram::create([
                'creator_id' => $cp2->id,
                'title' => 'Everyday Nigerian High-Protein Meal Guide (Budget-Friendly)',
                'summary' => '21 familiar Nigerian breakfasts, lunches, and dinners with local portion spoons, market substitutions, and Scan & Track presets.',
                'audience' => 'Busy adults wanting sustainable energy without imported diet foods',
                'prerequisites' => 'General wellness use only; consult a physician for medical conditions',
                'duration_weeks' => 4,
                'equipment_needed' => 'Standard Nigerian kitchen',
                'delivery_format' => 'Digital guide + shopping list + manual pilot Q&A',
                'access_period' => 'Lifetime access to v1.0 guide',
                'support_promise' => 'Group Q&A every Sunday evening',
                'price_kobo' => 750000,
                'refund_policy' => 'Full refund within 48 hours of delivery if the guide does not match its preview.',
                'version_date' => '2026-10-15',
                'allergen_disclaimer' => 'Contains recipes with peanuts (groundnut), fish, eggs, and melon seeds (egusi). Substitutions provided. General education only—not a universal calorie prescription or medical advice.',
                'is_nutrition_related' => true,
                'sample_preview' => [
                    'Breakfast: Moi-Moi + 2 Boiled Eggs + Ginger Zobo (~430 kcal, 24g protein)',
                    'Lunch: 1.5 spoons Jollof Rice + Grilled Titus + Coleslaw (~580 kcal, 30g protein)',
                    'Budget swap guide: Titus ↔ Eggs ↔ Honey Beans',
                ],
            ]);
        }

        $this->call(ChatGptHubSeeder::class);
    }
}
