<?php

namespace Database\Seeders;

use App\Models\Gym;
use App\Models\HubItem;
use App\Models\HubMember;
use App\Models\HubPost;
use App\Models\MembershipPlan;
use App\Models\User;
use App\Models\UserAppState;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class ChatGptHubSeeder extends Seeder
{
    public function run(): void
    {
        $pw = Hash::make('gymup2026');

        // 1. Seed the ChatGPT UI's 3 signature Abeokuta gyms so Discover & Nearby match 1:1
        $uiGyms = [
            [
                'slug' => 'forge-fitness-oke-ilewo',
                'name' => 'Forge Fitness',
                'area' => 'Oke-Ilewo, Abeokuta',
                'address' => 'Oke-Ilewo Road, Abeokuta',
                'manager_name' => 'Kunle Forge',
                'manager_contact' => '+234 803 555 0210',
                'opening_hours' => '6 am – 9 pm',
                'equipment' => ['Free weights', 'Squat racks', 'Locker rooms'],
                'amenities' => ['Locker rooms', 'Spotter coaches'],
                'cancellation_terms' => 'Monthly rolling access · Cancel anytime before next cycle.',
                'description' => 'Free weights, squat racks and locker rooms',
                'price_kobo' => 2200000,
            ],
            [
                'slug' => 'the-movement-club-ibara',
                'name' => 'The Movement Club',
                'area' => 'Ibara, Abeokuta',
                'address' => 'Presidential Boulevard, Ibara, Abeokuta',
                'manager_name' => 'Zainab Bello',
                'manager_contact' => '+234 809 555 0221',
                'opening_hours' => '7 am – 8 pm',
                'equipment' => ['Group cycling', 'Stretching studio', 'Showers'],
                'amenities' => ['Group classes', 'Showers'],
                'cancellation_terms' => 'Monthly pass · Flexible class booking.',
                'description' => 'Group cycling, stretching studio and showers',
                'price_kobo' => 1800000,
            ],
            [
                'slug' => 'core-athletics-adigbe',
                'name' => 'Core Athletics',
                'area' => 'Adigbe, Abeokuta',
                'address' => 'Adigbe Junction, Abeokuta',
                'manager_name' => 'Segun Bakare',
                'manager_contact' => '+234 812 555 0234',
                'opening_hours' => '6 am – 8 pm',
                'equipment' => ['Treadmills', 'Functional turf', 'Strength machines'],
                'amenities' => ['Cardio deck', 'Turf lane'],
                'cancellation_terms' => '30-day access · Verified Abeokuta partner.',
                'description' => 'Treadmills, functional turf and strength machines',
                'price_kobo' => 1500000,
            ],
        ];

        $forgeGym = null;
        foreach ($uiGyms as $g) {
            $price = $g['price_kobo'];
            unset($g['price_kobo']);
            $gym = Gym::updateOrCreate(['slug' => $g['slug']], array_merge($g, ['verified_at' => now()]));
            if ($gym->plans()->count() === 0) {
                MembershipPlan::create([
                    'gym_id' => $gym->id,
                    'name' => 'Monthly Membership',
                    'duration_days' => 30,
                    'price_kobo' => $price,
                    'joining_fee_kobo' => 0,
                ]);
            }
            if ($g['slug'] === 'forge-fitness-oke-ilewo') {
                $forgeGym = $gym;
            }
        }

        // 2. Seed Users & Public HubMembers for Ada, Wale, Forge Fitness, Femi, and Pilot Ops
        $adaUser = User::firstOrCreate(
            ['email' => 'ada@gymup.ng'],
            [
                'password' => $pw,
                'display_name' => 'Ada Okafor',
                'role' => 'CREATOR',
                'area' => 'Ibara, Abeokuta',
                'primary_goal' => 'Build strength',
                'weekly_session_goal' => 4,
                'daily_calorie_goal' => 2100,
            ]
        );

        $waleUser = User::firstOrCreate(
            ['email' => 'wale@gymup.ng'],
            [
                'password' => $pw,
                'display_name' => 'Wale Adebayo',
                'role' => 'CREATOR',
                'area' => 'Oke-Ilewo, Abeokuta',
                'primary_goal' => 'Build muscle',
                'weekly_session_goal' => 4,
                'daily_calorie_goal' => 2500,
            ]
        );

        $forgeUser = User::firstOrCreate(
            ['email' => 'forge@gymup.ng'],
            [
                'password' => $pw,
                'display_name' => 'Forge Fitness',
                'role' => 'GYM_STAFF',
                'area' => 'Oke-Ilewo, Abeokuta',
                'primary_goal' => 'Support Abeokuta lifters',
                'staff_gym_id' => $forgeGym?->id,
            ]
        );

        $femiUser = User::where('email', 'femi@gymup.ng')->first();
        $opsUser = User::where('email', 'ops@gymup.ng')->first();

        $hubMembers = [
            ['id' => 'ada', 'user_id' => $adaUser->id, 'name' => 'Ada Okafor', 'role' => 'Coach', 'bio' => 'Strength for beginners. Short sessions with dumbbells and a bench.', 'pic' => 'ada'],
            ['id' => 'wale', 'user_id' => $waleUser->id, 'name' => 'Wale Adebayo', 'role' => 'Creator', 'bio' => 'Bodyweight training, pull-ups and outdoor sessions in Abeokuta.', 'pic' => 'wale'],
            ['id' => 'forge', 'user_id' => $forgeUser->id, 'name' => 'Forge Fitness', 'role' => 'Gym owner', 'bio' => 'Oke-Ilewo, Abeokuta. Studio equipment, apparel and community events.', 'pic' => 'gym0'],
        ];
        if ($femiUser) {
            $hubMembers[] = ['id' => 'femi', 'user_id' => $femiUser->id, 'name' => 'Femi Ogunleye', 'role' => 'Member', 'bio' => 'Training 3x/week in Abeokuta & tracking local Nigerian meals.', 'pic' => 'tobi'];
        }
        if ($opsUser) {
            $hubMembers[] = ['id' => 'ops', 'user_id' => $opsUser->id, 'name' => 'Gym Up Pilot Ops', 'role' => 'Member', 'bio' => 'Abeokuta pilot operations, gym support & marketplace verification.', 'pic' => null];
        }

        foreach ($hubMembers as $hm) {
            HubMember::updateOrCreate(['id' => $hm['id']], $hm);
        }

        // 3. Seed the 8 Marketplace Listings as real database items
        $listings = [
            ['id' => 'foundation', 'title' => 'Strong Foundations', 'category' => 'Plans', 'price' => 12500, 'owner' => 'ada', 'pic' => 'adaPlan', 'description' => 'Four weeks of full-body training for beginners. Three sessions a week, with a pair of dumbbells and a bench.', 'terms' => '4 weeks · Beginner · 30 minutes per session', 'content' => "Week 1 · Learn the movements\nA · Goblet squat, floor press and supported row. Two sets of 8 each.\nB · Hip bridge, seated press and dead bug. Two sets of 8 each.\nC · Step-up, incline push-up and farmer carry. Two rounds.\nWeek 2 · Repeat A, B and C with 10 reps where comfortable.\nWeek 3 · Add one set if you feel ready.\nWeek 4 · Repeat the sessions and record the weights you used.", 'stock' => null, 'status' => 'Listed'],
            ['id' => 'loops', 'title' => 'Resistance band set', 'category' => 'Accessories', 'price' => 14500, 'owner' => 'ada', 'pic' => 'bands', 'description' => 'Three woven loops in light, medium and firm resistance. Includes a mesh carry pouch.', 'terms' => 'Pickup in Ibara · 7-day returns on unused sets', 'content' => null, 'stock' => 8, 'status' => 'Listed'],
            ['id' => 'iron', 'title' => 'Cast iron kettlebell', 'category' => 'Equipment', 'price' => 32000, 'owner' => 'forge', 'pic' => 'bell', 'description' => 'A 12 kg cast iron kettlebell with a wide handle and a flat base. Matte black finish.', 'terms' => 'Forge Fitness pickup · Inspect before collection', 'content' => null, 'stock' => 8, 'status' => 'Listed'],
            ['id' => 'pull', 'title' => 'Pull-up Progression', 'category' => 'Plans', 'price' => 8500, 'owner' => 'wale', 'pic' => 'walePlan', 'description' => 'Six weeks of structured pulling sessions. For intermediate trainees with a pull-up bar and bands.', 'terms' => '6 weeks · Intermediate · 2 days per week', 'content' => "Weeks 1–2 · Active hangs and band-assisted rows. Three easy sets each.\nWeeks 3–4 · Assisted pull-ups and rows, three sets of five.\nWeeks 5–6 · Practice controlled single reps, then repeat assisted rows.", 'stock' => null, 'status' => 'Listed'],
            ['id' => 'bottle', 'title' => 'Insulated shaker', 'category' => 'Accessories', 'price' => 9000, 'owner' => 'wale', 'pic' => 'bottle', 'description' => 'Matte orange stainless steel shaker with a flip lid and a 650 ml capacity.', 'terms' => 'Pickup in Ibara · Unopened returns within 7 days', 'content' => null, 'stock' => 8, 'status' => 'Listed'],
            ['id' => 'bag', 'title' => 'Studio duffel', 'category' => 'Accessories', 'price' => 28500, 'owner' => 'forge', 'pic' => 'duffel', 'description' => 'A lightweight 35 L duffel with a separate shoe pocket and adjustable shoulder strap.', 'terms' => 'Forge Fitness pickup · 7-day returns if unused', 'content' => null, 'stock' => 8, 'status' => 'Listed'],
            ['id' => 'top', 'title' => 'Training tee', 'category' => 'Apparel', 'price' => 16000, 'owner' => 'wale', 'pic' => 'tee', 'description' => 'Relaxed fit, black cotton jersey. Size M with a dropped shoulder.', 'terms' => 'Ibara pickup · Exchanges within 7 days', 'content' => null, 'stock' => 8, 'status' => 'Listed'],
            ['id' => 'whey', 'title' => 'Whey protein powder', 'category' => 'Supplements', 'price' => 48000, 'owner' => 'forge', 'pic' => 'whey', 'description' => 'Illustrative packaging for a supplement listing. Held in moderation queue pending NAFDAC verification.', 'terms' => 'Review required · No ordering until verified', 'content' => null, 'stock' => 8, 'status' => 'Review'],
        ];

        foreach ($listings as $item) {
            HubItem::updateOrCreate(['id' => $item['id']], $item);
        }

        // 4. Seed Community Posts as real database records
        $posts = [
            ['id' => 'start', 'owner' => 'ada', 'body' => 'When I started lifting, I kept changing my routine. What helped was sticking with the same three sessions for a month. Here’s how I structure them now.', 'listing' => 'foundation', 'pic' => 'adaPlan'],
            ['id' => 'sat', 'owner' => 'forge', 'body' => 'Saturday crew check-in. Would you rather start with a group run or a strength circuit?', 'listing' => null, 'pic' => 'squad'],
            ['id' => 'bar', 'owner' => 'wale', 'body' => 'First pull-up or first set of ten? Tell me what you’re working towards this month.', 'listing' => 'pull', 'pic' => null],
        ];

        foreach ($posts as $post) {
            HubPost::firstOrCreate(['id' => $post['id']], $post);
        }

        // 5. Seed initial UserAppState for Femi, Ada, Forge, and Ops so demo sign-in skips repetitive onboarding
        $today = now()->setTimezone('Africa/Lagos')->format('Y-m-d');
        $yesterday = now()->setTimezone('Africa/Lagos')->subDay()->format('Y-m-d');
        $twoDaysAgo = now()->setTimezone('Africa/Lagos')->subDays(2)->format('Y-m-d');

        if ($femiUser && UserAppState::where('user_id', $femiUser->id)->doesntExist()) {
            UserAppState::create([
                'user_id' => $femiUser->id,
                'state_json' => [
                    'name' => 'Femi',
                    'cal' => 2200,
                    'goal' => 3,
                    'seed' => false,
                    'onboarded' => true,
                    'place' => 'Gym',
                    'joined' => true,
                    'start' => now()->setTimezone('Africa/Lagos')->subDays(5)->format('Y-m-d'),
                    'workouts' => [
                        ['day' => $yesterday, 'title' => 'Lower Body Power', 'mins' => 42],
                        ['day' => $twoDaysAgo, 'title' => 'Upper Body Strength', 'mins' => 48],
                    ],
                    'meals' => [
                        ['name' => 'Moi-Moi & Omelette', 'kcal' => 440, 'p' => 25, 'c' => 28, 'f' => 25, 'grams' => 290, 'slot' => 'Breakfast', 'day' => $today],
                    ],
                    'saved' => [0],
                    'visits' => [],
                    'read' => false,
                    'session' => null,
                    'personal' => [
                        'fullName' => 'Femi Ogunleye',
                        'location' => 'Kuto, Abeokuta',
                        'focus' => 'Build strength',
                        'experience' => 'Intermediate',
                        'steps' => 8000,
                        'p' => 140,
                        'c' => 240,
                        'f' => 70,
                        'unit' => 'kg',
                        'weights' => [$today => 76.5],
                        'height' => '178',
                        'goalWeight' => 78,
                    ],
                ],
            ]);
        }

        foreach ([$adaUser, $waleUser, $forgeUser, $opsUser] as $demoU) {
            if ($demoU && UserAppState::where('user_id', $demoU->id)->doesntExist()) {
                UserAppState::create([
                    'user_id' => $demoU->id,
                    'state_json' => [
                        'name' => explode(' ', $demoU->display_name)[0],
                        'cal' => $demoU->daily_calorie_goal ?? 2300,
                        'goal' => $demoU->weekly_session_goal ?? 3,
                        'seed' => false,
                        'onboarded' => true,
                        'place' => 'Gym',
                        'joined' => true,
                        'start' => $today,
                        'workouts' => [],
                        'meals' => [],
                        'saved' => [],
                        'visits' => [],
                        'read' => false,
                        'session' => null,
                        'personal' => [
                            'fullName' => $demoU->display_name,
                            'location' => $demoU->area,
                            'focus' => 'Build strength',
                            'experience' => 'Intermediate',
                        ],
                    ],
                ]);
            }
        }
    }
}
