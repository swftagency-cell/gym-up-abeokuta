import { PrismaClient } from "@prisma/client";
import { hashPassword, generateShortToken } from "../src/lib/crypto";

const prisma = new PrismaClient();

const NIGERIAN_FOOD_LIBRARY = [
  // Nigerian Mains
  {
    name: "Jollof Rice (Party Style)",
    localAliases: "jollof, party rice, smokey jollof",
    category: "NIGERIAN_MAIN",
    servingLabel: "1 cooking spoon (~150g)",
    servingGrams: 150,
    caloriesKcal: 260,
    proteinG: 5.2,
    carbsG: 42.0,
    fatG: 7.8,
    affordabilityTag: "Budget-friendly",
    substitutions: "Pair with grilled chicken or boiled egg for higher protein",
  },
  {
    name: "Nigerian Fried Rice",
    localAliases: "fried rice, mixed veg rice",
    category: "NIGERIAN_MAIN",
    servingLabel: "1 cooking spoon (~150g)",
    servingGrams: 150,
    caloriesKcal: 275,
    proteinG: 6.0,
    carbsG: 40.5,
    fatG: 9.5,
    affordabilityTag: "Moderate",
    substitutions: "Use extra mixed vegetables and light oil when cooking at home",
  },
  {
    name: "White Rice & Tomato Stew",
    localAliases: "rice and stew, boiled rice, ofada rice",
    category: "NIGERIAN_MAIN",
    servingLabel: "1 plate (2 spoons rice + 1 ladle stew)",
    servingGrams: 320,
    caloriesKcal: 460,
    proteinG: 9.0,
    carbsG: 76.0,
    fatG: 13.0,
    affordabilityTag: "Budget-friendly",
    substitutions: "Ofada rice offers slightly more fibre than polished white rice",
  },
  {
    name: "Ewa Agoyin / Stewed Honey Beans",
    localAliases: "beans, ewa, porridge beans, ewa riro",
    category: "NIGERIAN_MAIN",
    servingLabel: "1 medium bowl (~220g)",
    servingGrams: 220,
    caloriesKcal: 315,
    proteinG: 15.5,
    carbsG: 46.0,
    fatG: 7.5,
    affordabilityTag: "Budget-friendly",
    substitutions: "Great affordable plant protein; moderate palm oil sauce if cutting calories",
  },
  {
    name: "Fried Plantain (Dodo)",
    localAliases: "dodo, plantain, ripe plantain",
    category: "NIGERIAN_MAIN",
    servingLabel: "6 slices (~90g)",
    servingGrams: 90,
    caloriesKcal: 215,
    proteinG: 1.3,
    carbsG: 34.0,
    fatG: 8.5,
    affordabilityTag: "Budget-friendly",
    substitutions: "Roasted plantain (Boli) has ~135 kcal per 90g with minimal oil",
  },
  {
    name: "Roasted Plantain (Boli)",
    localAliases: "boli, bole, grilled plantain",
    category: "NIGERIAN_MAIN",
    servingLabel: "1 medium finger (~150g)",
    servingGrams: 150,
    caloriesKcal: 210,
    proteinG: 2.0,
    carbsG: 50.0,
    fatG: 0.6,
    affordabilityTag: "Budget-friendly",
    substitutions: "Pairs well with grilled fish or groundnut",
  },
  {
    name: "Boiled Yam",
    localAliases: "yam, isu, white yam",
    category: "NIGERIAN_MAIN",
    servingLabel: "2 medium slices (~180g)",
    servingGrams: 180,
    caloriesKcal: 215,
    proteinG: 2.8,
    carbsG: 50.0,
    fatG: 0.3,
    affordabilityTag: "Budget-friendly",
    substitutions: "Pair with egg sauce or garden egg sauce",
  },
  {
    name: "Indomie Instant Noodles (Prepared + Egg)",
    localAliases: "indomie, noodles, super pack",
    category: "PACKAGED",
    barcode: "6151100001012",
    servingLabel: "1 standard pack (70g dry) + 1 egg",
    servingGrams: 260,
    caloriesKcal: 390,
    proteinG: 13.5,
    carbsG: 46.0,
    fatG: 16.5,
    affordabilityTag: "Budget-friendly",
    substitutions: "Add chopped spinach/ugwu and 2 boiled eggs for a post-workout meal",
  },
  // Swallows
  {
    name: "Eba (Garri Swallow)",
    localAliases: "eba, garri, cassava swallow",
    category: "SWALLOW",
    servingLabel: "1 medium wrap (~250g)",
    servingGrams: 250,
    caloriesKcal: 360,
    proteinG: 1.5,
    carbsG: 86.0,
    fatG: 0.5,
    affordabilityTag: "Budget-friendly",
    substitutions: "Smaller fist-sized wrap (~150g) is ~215 kcal",
  },
  {
    name: "Amala (Yam Flour Swallow)",
    localAliases: "amala, elubo, black amala",
    category: "SWALLOW",
    servingLabel: "1 medium wrap (~250g)",
    servingGrams: 250,
    caloriesKcal: 330,
    proteinG: 3.5,
    carbsG: 77.0,
    fatG: 0.6,
    affordabilityTag: "Budget-friendly",
    substitutions: "Lighter calorie density than pounded yam per wrap",
  },
  {
    name: "Pounded Yam (Iyan)",
    localAliases: "iyan, pounded yam, poundo",
    category: "SWALLOW",
    servingLabel: "1 medium wrap (~250g)",
    servingGrams: 250,
    caloriesKcal: 395,
    proteinG: 4.0,
    carbsG: 93.0,
    fatG: 0.4,
    affordabilityTag: "Moderate",
    substitutions: "Oat swallow or unripe plantain fufu are higher-fibre alternatives",
  },
  {
    name: "Semovita / Semolina Swallow",
    localAliases: "semo, semovita, wheat swallow",
    category: "SWALLOW",
    servingLabel: "1 medium wrap (~250g)",
    servingGrams: 250,
    caloriesKcal: 350,
    proteinG: 8.5,
    carbsG: 75.0,
    fatG: 1.2,
    affordabilityTag: "Budget-friendly",
  },
  // Soups & Stews
  {
    name: "Egusi Soup (Melon Seed)",
    localAliases: "egusi, melon soup",
    category: "SOUP_STEW",
    servingLabel: "1 cooking ladle (~140g, without meat)",
    servingGrams: 140,
    caloriesKcal: 265,
    proteinG: 11.0,
    carbsG: 7.0,
    fatG: 21.5,
    affordabilityTag: "Moderate",
    substitutions: "Rich in healthy fats and protein; watch extra palm oil",
  },
  {
    name: "Efo Riro (Spinach Vegetable Soup)",
    localAliases: "efo riro, efo, vegetable soup, ugwu",
    category: "SOUP_STEW",
    servingLabel: "1 cooking ladle (~150g)",
    servingGrams: 150,
    caloriesKcal: 180,
    proteinG: 8.5,
    carbsG: 9.0,
    fatG: 12.0,
    affordabilityTag: "Budget-friendly",
    substitutions: "High micronutrient density; great with boiled yam or amala",
  },
  {
    name: "Ewedu & Gbegiri Combo",
    localAliases: "abula, ewedu, gbegiri, jute leaf",
    category: "SOUP_STEW",
    servingLabel: "1 serving (1 ladle ewedu + 1 ladle gbegiri)",
    servingGrams: 180,
    caloriesKcal: 145,
    proteinG: 7.5,
    carbsG: 17.0,
    fatG: 5.0,
    affordabilityTag: "Budget-friendly",
    substitutions: "Abeokuta classic—high fibre and gentle on calories before adding stew/meat",
  },
  {
    name: "Okro / Okra Soup (Plain)",
    localAliases: "okro, okra, ila, ilasepo",
    category: "SOUP_STEW",
    servingLabel: "1 cooking ladle (~150g)",
    servingGrams: 150,
    caloriesKcal: 95,
    proteinG: 4.5,
    carbsG: 10.5,
    fatG: 4.0,
    affordabilityTag: "Budget-friendly",
  },
  // Proteins
  {
    name: "Beef Suya (Spiced Grilled Beef)",
    localAliases: "suya, beef suya, mallam suya",
    category: "PROTEIN",
    servingLabel: "1 regular portion (~120g)",
    servingGrams: 120,
    caloriesKcal: 285,
    proteinG: 28.0,
    carbsG: 6.5,
    fatG: 16.0,
    affordabilityTag: "Moderate",
    substitutions: "Ask for lean cuts and moderate yaji/oil; great with fresh onions & cabbage",
  },
  {
    name: "Grilled Chicken Thigh / Drumstick",
    localAliases: "chicken, peppe chicken, grilled chicken",
    category: "PROTEIN",
    servingLabel: "1 medium piece (~130g)",
    servingGrams: 130,
    caloriesKcal: 230,
    proteinG: 27.0,
    carbsG: 1.5,
    fatG: 12.5,
    affordabilityTag: "Moderate",
  },
  {
    name: "Grilled Titus / Mackerel Fish",
    localAliases: "titus, mackerel, grilled fish, panla",
    category: "PROTEIN",
    servingLabel: "1 medium cut (~120g)",
    servingGrams: 120,
    caloriesKcal: 245,
    proteinG: 23.0,
    carbsG: 0.5,
    fatG: 16.5,
    affordabilityTag: "Budget-friendly",
    substitutions: "Excellent source of Omega-3 fatty acids and protein",
  },
  {
    name: "Moi-Moi (Steamed Bean Pudding)",
    localAliases: "moi moi, moin moin, bean pudding",
    category: "PROTEIN",
    servingLabel: "1 medium wrap/cup (~160g)",
    servingGrams: 160,
    caloriesKcal: 225,
    proteinG: 11.5,
    carbsG: 24.0,
    fatG: 9.2,
    affordabilityTag: "Budget-friendly",
    substitutions: "Pair with pap (ogi) or oats for a balanced Abeokuta breakfast",
  },
  {
    name: "Boiled Egg",
    localAliases: "egg, boiled eggs, eyin",
    category: "PROTEIN",
    servingLabel: "1 large egg (~50g)",
    servingGrams: 50,
    caloriesKcal: 78,
    proteinG: 6.3,
    carbsG: 0.6,
    fatG: 5.3,
    affordabilityTag: "Budget-friendly",
  },
  {
    name: "Omelette (2 Eggs, Peppers & Onions)",
    localAliases: "fried egg, egg sauce, omelette",
    category: "PROTEIN",
    servingLabel: "2 eggs with light oil (~130g)",
    servingGrams: 130,
    caloriesKcal: 215,
    proteinG: 13.0,
    carbsG: 3.5,
    fatG: 16.0,
    affordabilityTag: "Budget-friendly",
  },
  // Breakfast, Snacks & Drinks
  {
    name: "Akara (Fried Bean Cakes)",
    localAliases: "akara, bean balls",
    category: "SNACK",
    servingLabel: "3 medium balls (~120g)",
    servingGrams: 120,
    caloriesKcal: 270,
    proteinG: 10.5,
    carbsG: 23.0,
    fatG: 15.0,
    affordabilityTag: "Budget-friendly",
  },
  {
    name: "Pap / Ogi (Unsweetened) + Milk",
    localAliases: "pap, ogi, akamu, koko",
    category: "EVERYDAY",
    servingLabel: "1 medium mug (~250ml)",
    servingGrams: 250,
    caloriesKcal: 145,
    proteinG: 4.0,
    carbsG: 27.0,
    fatG: 2.5,
    affordabilityTag: "Budget-friendly",
  },
  {
    name: "Rolled Oats Porridge + Banana",
    localAliases: "oats, oatmeal, quaker oats",
    category: "EVERYDAY",
    barcode: "5010029000016",
    servingLabel: "1 bowl (50g dry oats + 1 small banana)",
    servingGrams: 300,
    caloriesKcal: 280,
    proteinG: 8.5,
    carbsG: 50.0,
    fatG: 4.5,
    affordabilityTag: "Moderate",
  },
  {
    name: "Agege Bread (Soft White Loaf)",
    localAliases: "bread, agege bread, sliced bread",
    category: "EVERYDAY",
    servingLabel: "2 thick slices (~100g)",
    servingGrams: 100,
    caloriesKcal: 275,
    proteinG: 8.2,
    carbsG: 52.0,
    fatG: 3.8,
    affordabilityTag: "Budget-friendly",
  },
  {
    name: "Puff-Puff",
    localAliases: "puff puff, small chops",
    category: "SNACK",
    servingLabel: "3 medium balls (~105g)",
    servingGrams: 105,
    caloriesKcal: 310,
    proteinG: 5.0,
    carbsG: 45.0,
    fatG: 12.0,
    affordabilityTag: "Budget-friendly",
  },
  {
    name: "Roasted Groundnuts (Peanuts)",
    localAliases: "groundnut, epa, peanuts",
    category: "SNACK",
    servingLabel: "1 small handful (~30g)",
    servingGrams: 30,
    caloriesKcal: 175,
    proteinG: 7.5,
    carbsG: 5.5,
    fatG: 14.5,
    affordabilityTag: "Budget-friendly",
  },
  {
    name: "Gala Beef Sausage Roll",
    localAliases: "gala, sausage roll, traffic snack",
    category: "PACKAGED",
    barcode: "6151100020105",
    servingLabel: "1 regular roll (75g)",
    servingGrams: 75,
    caloriesKcal: 270,
    proteinG: 7.0,
    carbsG: 31.0,
    fatG: 13.0,
    affordabilityTag: "Budget-friendly",
  },
  {
    name: "Peak Evaporated Milk (Sachet / Tin Splash)",
    localAliases: "peak milk, evaporated milk",
    category: "PACKAGED",
    barcode: "8716200701125",
    servingLabel: "2 tablespoons (30ml)",
    servingGrams: 30,
    caloriesKcal: 42,
    proteinG: 2.1,
    carbsG: 3.0,
    fatG: 2.4,
    affordabilityTag: "Budget-friendly",
  },
  {
    name: "Zobo Drink (Lightly Sweetened Hibiscus)",
    localAliases: "zobo, hibiscus drink",
    category: "DRINK",
    servingLabel: "1 bottle (500ml)",
    servingGrams: 500,
    caloriesKcal: 85,
    proteinG: 0.5,
    carbsG: 21.0,
    fatG: 0.0,
    affordabilityTag: "Budget-friendly",
    substitutions: "Unsweetened ginger-pineapple zobo is ~45 kcal per 500ml",
  },
  {
    name: "Maltina Classic (330ml Can)",
    localAliases: "malt, maltina, amstel",
    category: "PACKAGED",
    barcode: "6151100050331",
    servingLabel: "1 can (330ml)",
    servingGrams: 330,
    caloriesKcal: 165,
    proteinG: 1.5,
    carbsG: 39.0,
    fatG: 0.0,
    affordabilityTag: "Budget-friendly",
  },
  {
    name: "Coca-Cola Original (500ml PET)",
    localAliases: "coke, soft drink, mineral",
    category: "PACKAGED",
    barcode: "5449000000996",
    servingLabel: "1 bottle (500ml)",
    servingGrams: 500,
    caloriesKcal: 210,
    proteinG: 0.0,
    carbsG: 53.0,
    fatG: 0.0,
    affordabilityTag: "Budget-friendly",
    substitutions: "Water or Zero Sugar saves 210 kcal",
  },
  {
    name: "Whey Protein Shake (1 Scoop in Water)",
    localAliases: "protein shake, whey",
    category: "DRINK",
    servingLabel: "1 scoop (30g)",
    servingGrams: 30,
    caloriesKcal: 120,
    proteinG: 24.0,
    carbsG: 3.0,
    fatG: 1.5,
    affordabilityTag: "Premium",
  },
];

async function main() {
  console.log("Seeding Gym Up Abeokuta pilot database...");

  // 1. Seed Nigerian & Everyday Food Library
  for (const food of NIGERIAN_FOOD_LIBRARY) {
    const existing = food.barcode
      ? await prisma.foodItem.findUnique({ where: { barcode: food.barcode } })
      : await prisma.foodItem.findFirst({ where: { name: food.name } });

    if (!existing) {
      await prisma.foodItem.create({ data: food });
    }
  }

  // 2. Seed 3 Verified Abeokuta Pilot Gyms
  const gymData = [
    {
      slug: "olumo-strength-house-kuto",
      name: "Olumo Strength House (Pilot Partner)",
      area: "Kuto, Abeokuta",
      address: "Plot 14, Abiola Way, near Kuto Roundabout, Abeokuta",
      managerName: "Tunde Adeyemi",
      managerContact: "+234 803 555 0141",
      openingHours: "Mon–Sat 6:00 AM – 9:00 PM · Sun 2:00 PM – 7:00 PM",
      equipmentJson: JSON.stringify([
        "Squat Racks (3)",
        "Olympic Barbells & Plates",
        "Dumbbells 2.5–45 kg",
        "Cable Crossover",
        "Treadmills & Rowers",
        "Kettlebells",
      ]),
      amenitiesJson: JSON.stringify([
        "Free Beginner Induction",
        "Lockers & Changing Room",
        "Backup Generator",
        "Water Refill Station",
      ]),
      womenOnlySessions: "Tue & Thu 9:00 AM – 11:00 AM",
      accessibilityNotes: "Ground-floor main strength hall with step-free entrance",
      beginnerInduction: true,
      cancellationTerms:
        "Cancel renewal anytime before period end. Unused 30-day passes eligible for review/refund within 48 hours of purchase if unvisited (FCCPA-aligned).",
      description:
        "Community-first strength and conditioning gym in Kuto with welcoming coaches, clear beginner orientation, and reliable evening power.",
      plans: [
        {
          name: "Monthly Full Access",
          durationDays: 30,
          priceKobo: 2000000, // NGN 20,000
          joiningFeeKobo: 200000, // NGN 2,000 one-time
          accessRestrictions: "Full access during all published opening hours",
        },
        {
          name: "Student / Off-Peak Monthly",
          durationDays: 30,
          priceKobo: 1350000, // NGN 13,500
          joiningFeeKobo: 0,
          accessRestrictions: "Mon–Fri 9:00 AM – 4:00 PM only",
        },
        {
          name: "First-Visit Trial Day Pass",
          durationDays: 1,
          priceKobo: 250000, // NGN 2,500
          joiningFeeKobo: 0,
          accessRestrictions: "Single visit + 20-minute beginner orientation",
        },
      ],
    },
    {
      slug: "rockcity-movement-ibara-gra",
      name: "RockCity Movement Studio (Pilot Partner)",
      area: "Ibara GRA, Abeokuta",
      address: "22 Quarry Road Extension, Ibara GRA, Abeokuta",
      managerName: "Amina Balogun",
      managerContact: "+234 809 555 0188",
      openingHours: "Mon–Sat 5:30 AM – 8:30 PM · Sun Closed",
      equipmentJson: JSON.stringify([
        "Functional Turf",
        "Dumbbells 2–35 kg",
        "Assault Bikes & Treadmills",
        "Smith Machine",
        "Resistance Bands & Mats",
        "Pull-Up Rig",
      ]),
      amenitiesJson: JSON.stringify([
        "Air-Conditioned Studio",
        "Showers & Towels",
        "Saturday Group Conditioning",
        "Dedicated Parking",
      ]),
      womenOnlySessions: "Mon, Wed, Fri 10:00 AM – 12:00 PM",
      accessibilityNotes: "Wide ground-floor studio doors and seated mobility equipment",
      beginnerInduction: true,
      cancellationTerms:
        "No lock-in contract. Refunds handled within 3 business days for verified service issues.",
      description:
        "Bright, air-conditioned functional fitness and cardio studio in Ibara GRA known for supportive Saturday group sessions and beginner-friendly coaching.",
      plans: [
        {
          name: "Monthly Unlimited + Classes",
          durationDays: 30,
          priceKobo: 2500000, // NGN 25,000
          joiningFeeKobo: 0,
          accessRestrictions: "Includes gym floor and all scheduled group classes",
        },
        {
          name: "10-Visit Flex Pack",
          durationDays: 60,
          priceKobo: 1800000, // NGN 18,000
          joiningFeeKobo: 0,
          accessRestrictions: "Valid for 60 days from first check-in",
        },
      ],
    },
    {
      slug: "gateway-iron-panseke",
      name: "Gateway Iron & Fitness (Pilot Partner)",
      area: "Panseke, Abeokuta",
      address: "1st Floor, Panseke Plaza, Lalubu Street, Abeokuta",
      managerName: "Chinedu Okafor",
      managerContact: "+234 812 555 0194",
      openingHours: "Mon–Sat 6:00 AM – 9:30 PM · Sun 3:00 PM – 7:00 PM",
      equipmentJson: JSON.stringify([
        "Heavy Dumbbells up to 50 kg",
        "Bench Press Stations (3)",
        "Leg Press & Hack Squat",
        "Lat Pulldown & Seated Row",
        "Spin Bikes",
      ]),
      amenitiesJson: JSON.stringify([
        "Budget-Friendly Rates",
        "Community Notice Board",
        "Changing Area",
        "Evening Coach on Floor",
      ]),
      womenOnlySessions: null,
      accessibilityNotes: "1st floor via staircase; call front desk for orientation assistance",
      beginnerInduction: true,
      cancellationTerms:
        "Monthly pass valid for 30 calendar days in Africa/Lagos time. Disputed visits resolved with manager.",
      description:
        "No-nonsense neighborhood lifting gym in Panseke popular with university students, working professionals, and regular lifters.",
      plans: [
        {
          name: "Standard Monthly",
          durationDays: 30,
          priceKobo: 1500000, // NGN 15,000
          joiningFeeKobo: 100000, // NGN 1,000
          accessRestrictions: "Full equipment access Mon–Sun",
        },
        {
          name: "Weekly Consistency Pass",
          durationDays: 7,
          priceKobo: 500000, // NGN 5,000
          joiningFeeKobo: 0,
          accessRestrictions: "7 consecutive days from activation",
        },
      ],
    },
  ];

  const seededGyms: Record<string, { id: string; planId: string }> = {};

  for (const g of gymData) {
    const { plans, ...gymFields } = g;
    const gym = await prisma.gym.upsert({
      where: { slug: g.slug },
      update: gymFields,
      create: gymFields,
    });

    const existingPlans = await prisma.membershipPlan.findMany({ where: { gymId: gym.id } });
    let firstPlanId = existingPlans[0]?.id;
    if (existingPlans.length === 0) {
      for (const p of plans) {
        const created = await prisma.membershipPlan.create({
          data: { ...p, gymId: gym.id },
        });
        if (!firstPlanId) firstPlanId = created.id;
      }
    }
    seededGyms[g.slug] = { id: gym.id, planId: firstPlanId! };
  }

  const demoPasswordHash = hashPassword("gymup2026");

  // 3. Seed Demo Users (Member, Gym Staff, Creator, Operator)
  const member = await prisma.user.upsert({
    where: { email: "femi@gymup.ng" },
    update: {},
    create: {
      email: "femi@gymup.ng",
      passwordHash: demoPasswordHash,
      displayName: "Femi Ogunleye",
      role: "MEMBER",
      area: "Kuto, Abeokuta",
      primaryGoal: "Train 3x/week & fuel consistently with local meals",
      weeklySessionGoal: 3,
      dailyCalorieGoal: 2200,
      dailyProteinGoalG: 130,
      defaultVisibility: "PRIVATE",
    },
  });

  const gymStaff = await prisma.user.upsert({
    where: { email: "staff@olumostrength.ng" },
    update: {},
    create: {
      email: "staff@olumostrength.ng",
      passwordHash: demoPasswordHash,
      displayName: "Tunde Adeyemi (Olumo Staff)",
      role: "GYM_STAFF",
      area: "Kuto, Abeokuta",
      primaryGoal: "Support welcoming first visits for Kuto members",
      staffGymId: seededGyms["olumo-strength-house-kuto"].id,
    },
  });

  const creator1User = await prisma.user.upsert({
    where: { email: "coach.kemi@gymup.ng" },
    update: {},
    create: {
      email: "coach.kemi@gymup.ng",
      passwordHash: demoPasswordHash,
      displayName: "Coach Kemi Adediran",
      role: "CREATOR",
      area: "Ibara GRA, Abeokuta",
      primaryGoal: "Help busy beginners build lasting strength",
    },
  });

  const creator2User = await prisma.user.upsert({
    where: { email: "coach.seyi@gymup.ng" },
    update: {},
    create: {
      email: "coach.seyi@gymup.ng",
      passwordHash: demoPasswordHash,
      displayName: "Seyi Ogunbiyi, RDN-Reviewed",
      role: "CREATOR",
      area: "Panseke, Abeokuta",
      primaryGoal: "Practical Nigerian meal structure without crash diets",
    },
  });

  await prisma.user.upsert({
    where: { email: "ops@gymup.ng" },
    update: {},
    create: {
      email: "ops@gymup.ng",
      passwordHash: demoPasswordHash,
      displayName: "Gym Up Pilot Ops",
      role: "OPERATOR",
      area: "Abeokuta",
      primaryGoal: "Keep trust, payments & moderation reliable",
    },
  });

  // 4. Seed Active Entitlement for Demo Member at Olumo Strength House
  const existingEntitlement = await prisma.entitlement.findFirst({
    where: { userId: member.id, gymId: seededGyms["olumo-strength-house-kuto"].id },
  });
  if (!existingEntitlement) {
    const now = new Date();
    const end = new Date(now.getTime() + 24 * 24 * 60 * 60 * 1000);
    await prisma.entitlement.create({
      data: {
        userId: member.id,
        gymId: seededGyms["olumo-strength-house-kuto"].id,
        planNameSnapshot: "Monthly Full Access",
        priceKoboSnapshot: 2000000,
        termsSnapshot: "30 calendar days (Africa/Lagos). Pilot verified status.",
        status: "ACTIVE",
        startAt: new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000),
        endAt: end,
        qrToken: generateShortToken("OLUMO"),
        qrExpiresAt: new Date(now.getTime() + 15 * 60 * 1000),
      },
    });
  }

  // 5. Seed Sample Workouts & XP for Demo Member
  const existingWorkouts = await prisma.workoutSession.count({ where: { userId: member.id } });
  if (existingWorkouts === 0) {
    const now = new Date();
    const w1 = await prisma.workoutSession.create({
      data: {
        userId: member.id,
        title: "Back & Biceps — Foundations",
        category: "Strength",
        durationMin: 48,
        note: "Focused on controlled lat pulldowns and dumbbell rows. Felt strong after warm-up.",
        performedAt: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
        visibility: "PRIVATE",
        source: "SELF_REPORTED",
        clientIdempotencyKey: "seed-workout-1",
      },
    });
    const w2 = await prisma.workoutSession.create({
      data: {
        userId: member.id,
        title: "Lower Body & Mobility",
        category: "Strength",
        durationMin: 42,
        note: "Goblet squats, Romanian deadlifts, 10 min hip mobility.",
        performedAt: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000),
        visibility: "PRIVATE",
        source: "SELF_REPORTED",
        clientIdempotencyKey: "seed-workout-2",
      },
    });

    await prisma.xpEntry.createMany({
      data: [
        {
          userId: member.id,
          amount: 50,
          ruleVersion: "v1",
          sourceEventType: "WORKOUT_LOGGED",
          sourceEventId: w1.id,
          note: "Completed planned session: Back & Biceps — Foundations",
        },
        {
          userId: member.id,
          amount: 50,
          ruleVersion: "v1",
          sourceEventType: "WORKOUT_LOGGED",
          sourceEventId: w2.id,
          note: "Completed planned session: Lower Body & Mobility",
        },
      ],
    });

    await prisma.milestone.upsert({
      where: { userId_code: { userId: member.id, code: "FIRST_REP" } },
      update: {},
      create: {
        userId: member.id,
        code: "FIRST_REP",
        title: "First Rep",
        description: "Saved your very first workout on Gym Up.",
      },
    });
  }

  // 6. Seed Today's Sample Meal Log for Demo Member
  const existingMeals = await prisma.mealLog.count({ where: { userId: member.id } });
  if (existingMeals === 0) {
    await prisma.mealLog.create({
      data: {
        userId: member.id,
        mealType: "BREAKFAST",
        source: "LOCAL_LIBRARY",
        totalCaloriesKcal: 440,
        totalProteinG: 24.5,
        totalCarbsG: 27.5,
        totalFatG: 25.2,
        userConfirmed: true,
        note: "Post-morning mobility fuel",
        visibility: "PRIVATE",
        items: {
          create: [
            {
              name: "Moi-Moi (Steamed Bean Pudding)",
              quantity: 1,
              unitLabel: "1 medium wrap (~160g)",
              caloriesKcal: 225,
              proteinG: 11.5,
              carbsG: 24.0,
              fatG: 9.2,
            },
            {
              name: "Omelette (2 Eggs, Peppers & Onions)",
              quantity: 1,
              unitLabel: "2 eggs (~130g)",
              caloriesKcal: 215,
              proteinG: 13.0,
              carbsG: 3.5,
              fatG: 16.0,
            },
          ],
        },
      },
    });
  }

  // 7. Seed Crews (Gym Crew + Friend Crew) & Welcome Posts (Cold-start content plan, p.12)
  const gymCrew = await prisma.crew.upsert({
    where: { slug: "olumo-strength-crew" },
    update: {},
    create: {
      slug: "olumo-strength-crew",
      name: "Olumo Strength Crew (Kuto)",
      description:
        "Official member crew for Olumo Strength House. Weekly schedules, beginner Q&A, and friendly accountability.",
      type: "GYM_CREW",
      gymId: seededGyms["olumo-strength-house-kuto"].id,
      hostId: gymStaff.id,
      rules:
        "1. Respect every fitness level. 2. No body shaming or unsolicited weight advice. 3. Never post someone else's photo without consent.",
      isPrivate: false,
    },
  });

  const friendCrew = await prisma.crew.upsert({
    where: { slug: "abeokuta-consistency-squad" },
    update: {},
    create: {
      slug: "abeokuta-consistency-squad",
      name: "Abeokuta Consistency Squad",
      description:
        "Inclusive friend crew pursuing realistic weekly sessions together across Kuto, Ibara, and Panseke.",
      type: "FRIEND_CREW",
      hostId: member.id,
      rules:
        "Celebrate showing up, rest days count as recovery, and encourage anyone returning after a break.",
      isPrivate: false,
    },
  });

  for (const membership of [
    { crewId: gymCrew.id, userId: gymStaff.id, role: "STAFF" },
    { crewId: gymCrew.id, userId: member.id, role: "MEMBER" },
    { crewId: gymCrew.id, userId: creator1User.id, role: "MEMBER" },
    { crewId: friendCrew.id, userId: member.id, role: "HOST" },
    { crewId: friendCrew.id, userId: creator2User.id, role: "MEMBER" },
  ]) {
    await prisma.crewMembership.upsert({
      where: { crewId_userId: { crewId: membership.crewId, userId: membership.userId } },
      update: {},
      create: membership,
    });
  }

  const postCount = await prisma.crewPost.count({ where: { crewId: gymCrew.id } });
  if (postCount === 0) {
    await prisma.crewPost.createMany({
      data: [
        {
          crewId: gymCrew.id,
          authorId: gymStaff.id,
          type: "ANNOUNCEMENT",
          title: "Welcome to Olumo Strength House on Gym Up!",
          body: "New to strength training? Ask Tunde or any floor coach for your free 20-minute beginner induction. Generator runs automatically during evening peak hours (5–9 PM).",
          isPinned: true,
          encouragementCount: 7,
        },
        {
          crewId: gymCrew.id,
          authorId: gymStaff.id,
          type: "EVENT",
          title: "Saturday 7:30 AM Community Mobility & Lifting Clinic",
          body: "Open to all pilot members—bring water and a towel. We will cover squat depth, hinge mechanics, and how to pace a 45-minute session.",
          encouragementCount: 5,
        },
        {
          crewId: friendCrew.id,
          authorId: creator2User.id,
          type: "POST",
          title: "Quick tip on tracking Nigerian meals",
          body: "If you are using Scan & Track Calories, remember that soups like Egusi vary a lot by oil quantity—review the AI portion estimate and adjust spoons to fit your plate!",
          encouragementCount: 4,
        },
      ],
    });
  }

  // 8. Seed 4-Week Consistency Challenge (Blueprint p.13)
  const now = new Date();
  const challenge = await prisma.challenge.upsert({
    where: { slug: "abeokuta-4-week-consistency" },
    update: {},
    create: {
      slug: "abeokuta-4-week-consistency",
      title: "Abeokuta 4-Week Consistency Challenge",
      description:
        "Choose a realistic weekly session goal (2–5 sessions/week). Consistency beats intensity—recovery days are respected and extra sessions are capped at your goal so everyone competes fairly.",
      startDate: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
      endDate: new Date(now.getTime() + 23 * 24 * 60 * 60 * 1000),
      rules:
        "Score = % of enrolled participants hitting their own weekly goal. No entry fee or cash prize in the pilot. Minimum 15 enrolled members per gym for comparative ranking; smaller cohorts still participate.",
      minCohortPerGym: 15,
      isActive: true,
    },
  });

  await prisma.challengeEnrollment.upsert({
    where: { challengeId_userId: { challengeId: challenge.id, userId: member.id } },
    update: {},
    create: {
      challengeId: challenge.id,
      userId: member.id,
      gymId: seededGyms["olumo-strength-house-kuto"].id,
      weeklyGoalSnapshot: 3,
    },
  });

  // 9. Seed Merchant-Funded Offer (Blueprint p.14 — strictly separate from non-cash XP)
  const offerCount = await prisma.merchantOffer.count();
  if (offerCount === 0) {
    await prisma.merchantOffer.createMany({
      data: [
        {
          merchantName: "Olumo Strength House",
          title: "NGN 1,000 Off a Friend's Trial Day Pass",
          description:
            "Funded by Olumo Strength House (30 vouchers max). Bring a friend for their first coached visit.",
          discountLabel: "NGN 1,000 OFF",
          minSpendKobo: 250000,
          totalStock: 30,
          claimedCount: 4,
          expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
          terms:
            "One voucher per member. Not redeemable for cash. Valid at Kuto branch during published hours.",
        },
        {
          merchantName: "RockCity Active Wear (Abeokuta)",
          title: "15% Off Microfibre Gym Towel & Bottle Bundle",
          description:
            "Limited pilot partner voucher for members participating in the 4-Week Consistency Challenge.",
          discountLabel: "15% OFF",
          minSpendKobo: 500000,
          totalStock: 20,
          claimedCount: 2,
          expiresAt: new Date(now.getTime() + 25 * 24 * 60 * 60 * 1000),
          terms:
            "Pickup in Ibara GRA or Kuto partner desk. Stock reserved on claim; expires after 7 days if unused.",
        },
      ],
    });
  }

  // 10. Seed Verified Creators & Programs (Blueprint p.10)
  const cp1 = await prisma.creatorProfile.upsert({
    where: { userId: creator1User.id },
    update: {},
    create: {
      userId: creator1User.id,
      displayName: "Coach Kemi Adediran",
      area: "Ibara GRA, Abeokuta",
      bio: "Strength & mobility coach helping busy Abeokuta beginners move confidently in 45-minute sessions.",
      areaOfPractice: "Beginner Strength & Conditioning",
      identityVerified: true,
      qualificationsChecked: "NASM-CPT certificate sighted (Oct 2026)",
      qualificationNote:
        "Identity verified separately from coaching credentials. Not a medical or physiotherapy service.",
      sampleTipTitle: "3-Exercise Starter Warm-Up (6 Minutes)",
      sampleTipBody:
        "Before touching heavy weights: 10 bodyweight squats, 8 world's greatest stretches per side, and 12 banded pull-aparts. Your joints will thank you.",
    },
  });

  const cp2 = await prisma.creatorProfile.upsert({
    where: { userId: creator2User.id },
    update: {},
    create: {
      userId: creator2User.id,
      displayName: "Seyi Ogunbiyi",
      area: "Panseke, Abeokuta",
      bio: "Practical everyday Nigerian meal prep education—familiar ingredients, honest portions, and realistic market budgets.",
      areaOfPractice: "Practical Local Meal Education",
      identityVerified: true,
      qualificationsChecked: "B.Sc. Human Nutrition & Dietetics transcript sighted (Oct 2026)",
      qualificationNote:
        "General nutrition education only—not individualized clinical or medical nutrition therapy.",
      sampleTipTitle: "How to Balance an Abeokuta Lunch Plate",
      sampleTipBody:
        "Keep your favorite foods (Jollof, Amala, Beans) and build around a palm-sized protein (fish, chicken, eggs, moi-moi) plus leafy vegetables like Efo or Ewedu.",
    },
  });

  const progCount = await prisma.creatorProgram.count();
  if (progCount === 0) {
    await prisma.creatorProgram.createMany({
      data: [
        {
          creatorId: cp1.id,
          title: "4-Week Beginner Gym Confidence Plan",
          summary:
            "Three 45-minute full-body gym sessions per week mapped to standard Abeokuta gym equipment with alternatives.",
          audience: "Adults new to the gym or returning after 6+ months away",
          prerequisites: "Access to basic dumbbells, cables, or machines; comfortable exercising",
          durationWeeks: 4,
          equipmentNeeded: "Dumbbells, bench, lat pulldown/cable (home alternatives included)",
          deliveryFormat: "Structured weekly guide + manual pilot onboarding within 24h",
          accessPeriod: "90 days",
          supportPromise: "Coach replies within 24 hours (Mon–Sat)",
          priceKobo: 1000000, // NGN 10,000
          refundPolicy:
            "Full refund within 7 days if you have not completed Week 2 or if delivery fails.",
          versionDate: "2026-10-15",
          isNutritionRelated: false,
          samplePreviewJson: JSON.stringify([
            "Week 1 Day 1: Goblet Squat (3x10), Dumbbell Bench Press (3x10), Seated Row (3x12)",
            "Week 1 Day 2: Romanian Deadlift (3x10), Overhead Press (3x10), Plank (3x30s)",
            "Built-in Comeback Adjustments for busy weeks",
          ]),
        },
        {
          creatorId: cp2.id,
          title: "Everyday Nigerian High-Protein Meal Guide (Budget-Friendly)",
          summary:
            "21 familiar Nigerian breakfasts, lunches, and dinners with local portion spoons, market substitutions, and Scan & Track presets.",
          audience: "Busy adults wanting sustainable energy without imported diet foods",
          prerequisites: "General wellness use only; consult a physician for medical conditions",
          durationWeeks: 4,
          equipmentNeeded: "Standard Nigerian kitchen",
          deliveryFormat: "Digital guide + shopping list + manual pilot Q&A",
          accessPeriod: "Lifetime access to v1.0 guide",
          supportPromise: "Group Q&A every Sunday evening",
          priceKobo: 750000, // NGN 7,500
          refundPolicy:
            "Full refund within 48 hours of delivery if the guide does not match its preview.",
          versionDate: "2026-10-15",
          allergenDisclaimer:
            "Contains recipes with peanuts (groundnut), fish, eggs, and melon seeds (egusi). Substitutions provided. General education only—not a universal calorie prescription or medical advice.",
          isNutritionRelated: true,
          samplePreviewJson: JSON.stringify([
            "Breakfast: Moi-Moi + 2 Boiled Eggs + Ginger Zobo (~430 kcal, 24g protein)",
            "Lunch: 1.5 spoons Jollof Rice + Grilled Titus + Coleslaw (~580 kcal, 30g protein)",
            "Budget swap guide: Titus ↔ Eggs ↔ Honey Beans",
          ]),
        },
      ],
    });
  }

  console.log("Seed complete!");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
