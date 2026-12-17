export interface MeResponse {
  backend?: string;
  user: {
    id: string;
    email: string;
    displayName: string;
    role: string;
    area: string;
    primaryGoal: string;
    weeklySessionGoal: number;
    dailyCalorieGoal: number | null;
    dailyProteinGoalG: number | null;
    defaultVisibility: string;
    quietHoursStart: string;
    quietHoursEnd: string;
    workoutReminders: boolean;
    crewDigests: boolean;
    marketingConsent: boolean;
    researchConsent: boolean;
    comebackModeActive: boolean;
    deletionRequestedAt: string | null;
    staffGym: { id: string; name: string; slug: string; area: string } | null;
    creatorProfile: { id: string; displayName: string } | null;
  } | null;
  summary?: {
    weeklyWorkouts: number;
    weeklyGoal: number;
    totalXp: number;
    todayMealCount: number;
    todayCalories: number;
    todayProteinG: number;
    todayCarbsG: number;
    todayFatG: number;
  };
  entitlements?: Array<{
    id: string;
    planNameSnapshot: string;
    priceKoboSnapshot: number;
    termsSnapshot: string;
    status: string;
    startAt: string;
    endAt: string;
    qrToken: string;
    qrExpiresAt: string;
    gym: { id: string; name: string; slug: string; area: string; managerContact: string };
  }>;
  milestones?: Array<{
    id: string;
    code: string;
    title: string;
    description: string;
    achievedAt: string;
  }>;
  featureFlags?: {
    liveCheckout: boolean;
    aiMealScan: boolean;
    rewards: boolean;
    creatorCommerce: boolean;
  };
  demoAccounts?: Array<{
    id: string;
    email: string;
    displayName: string;
    role: string;
  }>;
}
