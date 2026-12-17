"use client";

import React, { useEffect, useState } from "react";
import {
  Camera,
  Dumbbell,
  Flame,
  CheckCircle2,
  Lock,
  Sparkles,
  WifiOff,
  RefreshCw,
  Trash2,
  HeartHandshake,
  ChevronRight,
} from "lucide-react";
import type { MeResponse } from "@/types/app";

interface MealLogItem {
  id: string;
  name: string;
  quantity: number;
  unitLabel: string;
  caloriesKcal: number;
}

interface MealLog {
  id: string;
  mealType: string;
  source: string;
  totalCaloriesKcal: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatG: number;
  loggedAt: string;
  note: string | null;
  items: MealLogItem[];
}

interface OfflineWorkoutDraft {
  clientIdempotencyKey: string;
  title: string;
  category: "Strength" | "Cardio" | "Mobility" | "Group Class" | "Recovery";
  durationMin: number;
  note?: string;
  visibility: "PRIVATE" | "CREW";
  createdAt: string;
}

const OFFLINE_DRAFTS_KEY = "gymup_offline_workout_drafts_v1";

interface Props {
  me: MeResponse;
  onRefreshMe: () => void;
  onOpenScanner: () => void;
  onNavigate: (tab: "today" | "discover" | "crew" | "journey" | "account") => void;
}

export default function TodayView({
  me,
  onRefreshMe,
  onOpenScanner,
  onNavigate,
}: Props) {
  const user = me.user!;
  const summary = me.summary!;

  // Quick workout form (<1 min logging per Blueprint p.16)
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<
    "Strength" | "Cardio" | "Mobility" | "Group Class" | "Recovery"
  >("Strength");
  const [durationMin, setDurationMin] = useState(45);
  const [note, setNote] = useState("");
  const [shareMoment, setShareMoment] = useState(false);
  const [myCrewId, setMyCrewId] = useState<string | null>(null);
  const [loggingWorkout, setLoggingWorkout] = useState(false);
  const [workoutBanner, setWorkoutBanner] = useState<string | null>(null);

  // Offline workout drafts
  const [drafts, setDrafts] = useState<OfflineWorkoutDraft[]>([]);
  const [syncingDrafts, setSyncingDrafts] = useState(false);

  // Today's meals
  const [todayMeals, setTodayMeals] = useState<MealLog[]>([]);
  const [loadingMeals, setLoadingMeals] = useState(true);

  async function loadTodayContext() {
    setLoadingMeals(true);
    try {
      const [mealsRes, crewsRes] = await Promise.all([
        fetch("/api/nutrition/meals?days=1"),
        fetch("/api/crews"),
      ]);
      if (mealsRes.ok) {
        const d = await mealsRes.json();
        setTodayMeals(d.todayMeals || []);
      }
      if (crewsRes.ok) {
        const c = await crewsRes.json();
        const joined = (c.crews || []).find(
          (crew: { isMember: boolean; id: string }) => crew.isMember
        );
        if (joined) setMyCrewId(joined.id);
      }
    } finally {
      setLoadingMeals(false);
    }
  }

  useEffect(() => {
    loadTodayContext();
    try {
      const saved = localStorage.getItem(OFFLINE_DRAFTS_KEY);
      if (saved) setDrafts(JSON.parse(saved));
    } catch {
      // ignore storage issues
    }
  }, [me.summary?.todayMealCount, me.summary?.weeklyWorkouts]);

  async function handleLogWorkout(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setLoggingWorkout(true);
    setWorkoutBanner(null);

    const payload: OfflineWorkoutDraft = {
      clientIdempotencyKey: `wk-${user.id}-${Date.now()}`,
      title: title.trim(),
      category,
      durationMin,
      note: note.trim() || undefined,
      visibility: shareMoment && myCrewId ? "CREW" : "PRIVATE",
      createdAt: new Date().toISOString(),
    };

    try {
      const res = await fetch("/api/workouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          shareToCrewId: shareMoment && myCrewId ? myCrewId : undefined,
        }),
      });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setTitle("");
      setNote("");
      setShareMoment(false);
      setWorkoutBanner(
        `Session saved privately${data.sharedPostId ? " & Moment shared to your Crew" : ""}! ${
          data.xpAwarded > 0 ? `+${data.xpAwarded} XP awarded.` : "Weekly XP cap reached — awesome consistency!"
        }`
      );
      onRefreshMe();
    } catch {
      // Blueprint p.16: keep workout drafts locally with visible unsynced state
      const updated = [payload, ...drafts];
      setDrafts(updated);
      try {
        localStorage.setItem(OFFLINE_DRAFTS_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      setTitle("");
      setNote("");
      setWorkoutBanner(
        "Saved locally as an unsynced offline draft. Tap Sync when your connection is back — retries will never duplicate."
      );
    } finally {
      setLoggingWorkout(false);
    }
  }

  async function syncOfflineDrafts() {
    if (drafts.length === 0) return;
    setSyncingDrafts(true);
    const remaining: OfflineWorkoutDraft[] = [];
    for (const draft of drafts) {
      try {
        const res = await fetch("/api/workouts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(draft),
        });
        if (!res.ok) remaining.push(draft);
      } catch {
        remaining.push(draft);
      }
    }
    setDrafts(remaining);
    try {
      localStorage.setItem(OFFLINE_DRAFTS_KEY, JSON.stringify(remaining));
    } catch {
      // ignore
    }
    setSyncingDrafts(false);
    onRefreshMe();
  }

  async function deleteMeal(id: string) {
    await fetch(`/api/nutrition/meals/${id}`, { method: "DELETE" });
    loadTodayContext();
    onRefreshMe();
  }

  const goalPct = Math.min(
    100,
    Math.round((summary.weeklyWorkouts / Math.max(1, summary.weeklyGoal)) * 100)
  );
  const calorieGoal = user.dailyCalorieGoal;
  const calPct = calorieGoal
    ? Math.min(100, Math.round((summary.todayCalories / calorieGoal) * 100))
    : 0;

  return (
    <div className="space-y-4 pb-6">
      {/* Hero Greeting & Weekly Consistency */}
      <section className="rounded-3xl bg-[#0f262e] p-5 text-white shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-teal-300">
              {user.area} · Africa/Lagos
            </p>
            <h1 className="mt-1 text-xl font-bold">
              Welcome back, {user.displayName.split(" ")[0]}
            </h1>
            <p className="mt-0.5 text-xs text-slate-300">{user.primaryGoal}</p>
          </div>
          <div className="rounded-2xl bg-white/10 px-3 py-2 text-right">
            <span className="block text-[10px] uppercase tracking-wider text-teal-200">
              Non-cash XP
            </span>
            <span className="text-lg font-extrabold text-white">{summary.totalXp}</span>
          </div>
        </div>

        {user.comebackModeActive && (
          <div className="mt-3 flex items-center gap-2 rounded-2xl bg-teal-900/60 px-3 py-2 text-xs text-teal-100">
            <HeartHandshake className="h-4 w-4 shrink-0 text-teal-300" />
            <span>
              Comeback Mode is on — earned milestones stay safe while you rebuild your rhythm.
            </span>
          </div>
        )}

        <div className="mt-4 rounded-2xl bg-white/10 p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-teal-100">This week&apos;s consistency</span>
            <span className="font-bold">
              {summary.weeklyWorkouts} / {summary.weeklyGoal} sessions
            </span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-[#14b8a6] transition-all duration-500"
              style={{ width: `${goalPct}%` }}
            />
          </div>
          <p className="mt-2 text-[11px] text-slate-300">
            {summary.weeklyWorkouts >= summary.weeklyGoal
              ? "Weekly goal complete! Take a recovery day guilt-free."
              : "Rest days are part of a sustainable plan, never a broken streak."}
          </p>
        </div>
      </section>

      {/* Unsynced Offline Drafts Banner (Blueprint p.16) */}
      {drafts.length > 0 && (
        <section className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <WifiOff className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>{drafts.length} unsynced workout draft(s)</strong> stored locally on this
              device.
            </span>
          </div>
          <button
            type="button"
            disabled={syncingDrafts}
            onClick={syncOfflineDrafts}
            className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-1.5 font-semibold text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingDrafts ? "animate-spin" : ""}`} />
            Sync
          </button>
        </section>
      )}

      {/* SCAN & TRACK MY CALORIES — TODAY CARD */}
      <section className="rounded-3xl border border-[#dde6e8] bg-white p-4 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#e6f6f4] text-[#0f8b7e]">
              <Flame className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0f262e]">Scan & Track My Calories</h2>
              <p className="text-[11px] text-slate-500 flex items-center gap-1">
                <Lock className="h-3 w-3" /> Private nutrition log · Nigerian food aware
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenScanner}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-[#0f8b7e] px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#0c7469]"
          >
            <Camera className="h-4 w-4" />
            Scan Meal
          </button>
        </div>

        {/* Daily Intake Summary */}
        <div className="mt-4 rounded-2xl bg-[#f4f7f7] p-3.5">
          {summary.todayMealCount === 0 ? (
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-[#0f262e]">Not logged yet today</p>
                <p className="text-xs text-slate-500">
                  Snap your breakfast or lunch, scan a barcode, or tap Local Foods.
                </p>
              </div>
              {calorieGoal && (
                <span className="rounded-xl bg-white px-2.5 py-1 text-xs font-semibold text-slate-600">
                  Target: {calorieGoal} kcal
                </span>
              )}
            </div>
          ) : (
            <>
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="text-2xl font-extrabold text-[#0f262e]">
                    {summary.todayCalories.toLocaleString()}
                  </span>
                  <span className="ml-1 text-xs font-medium text-slate-500">
                    kcal{calorieGoal ? ` / ${calorieGoal.toLocaleString()} kcal optional goal` : " logged today"}
                  </span>
                </div>
                <span className="text-xs font-semibold text-[#0f8b7e]">
                  {summary.todayMealCount} {summary.todayMealCount === 1 ? "meal" : "meals"}
                </span>
              </div>

              {calorieGoal && (
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-[#0f8b7e] transition-all"
                    style={{ width: `${calPct}%` }}
                  />
                </div>
              )}

              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-white p-2">
                  <span className="block text-[10px] text-slate-500">Protein</span>
                  <strong className="text-[#0f262e]">
                    {summary.todayProteinG}g
                    {user.dailyProteinGoalG ? ` / ${user.dailyProteinGoalG}g` : ""}
                  </strong>
                </div>
                <div className="rounded-xl bg-white p-2">
                  <span className="block text-[10px] text-slate-500">Carbs</span>
                  <strong className="text-[#0f262e]">{summary.todayCarbsG}g</strong>
                </div>
                <div className="rounded-xl bg-white p-2">
                  <span className="block text-[10px] text-slate-500">Fat</span>
                  <strong className="text-[#0f262e]">{summary.todayFatG}g</strong>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Today's Logged Meals */}
        {!loadingMeals && todayMeals.length > 0 && (
          <div className="mt-3 space-y-2">
            {todayMeals.map((meal) => (
              <div
                key={meal.id}
                className="flex items-start justify-between gap-2 rounded-2xl border border-[#eef3f4] bg-[#fbfdfd] p-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#e6f6f4] px-2 py-0.5 text-[10px] font-bold uppercase text-[#0f8b7e]">
                      {meal.mealType}
                    </span>
                    <span className="text-xs font-bold text-[#0f262e]">
                      {meal.totalCaloriesKcal} kcal
                    </span>
                    <span className="text-[11px] text-slate-500">
                      · P {meal.totalProteinG}g · C {meal.totalCarbsG}g · F {meal.totalFatG}g
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs text-slate-600">
                    {meal.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => deleteMeal(meal.id)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
                  aria-label="Delete meal"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* QUICK WORKOUT LOGGER (<1 min repeat log) */}
      <section className="rounded-3xl border border-[#dde6e8] bg-white p-4 shadow-2xs">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#0f262e] text-white">
              <Dumbbell className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0f262e]">Quick Workout Log</h2>
              <p className="text-[11px] text-slate-500">
                Private by default · Earn +50 XP per planned session
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleLogWorkout} className="space-y-3">
          <div>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What did you train? (e.g. Back & Biceps, 5km Run)"
              className="w-full rounded-xl border border-[#dde6e8] bg-[#f9fbfb] px-3.5 py-2.5 text-sm outline-none focus:border-[#0f8b7e] focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(["Strength", "Cardio", "Mobility", "Group Class", "Recovery"] as const).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    category === cat
                      ? "bg-[#0f262e] text-white"
                      : "bg-[#f4f7f7] text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {cat}
                </button>
              )
            )}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl bg-[#f4f7f7] px-3.5 py-2">
            <span className="text-xs font-semibold text-slate-600">Duration</span>
            <div className="flex items-center gap-1.5">
              {[20, 30, 45, 60, 75].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setDurationMin(mins)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                    durationMin === mins
                      ? "bg-[#0f8b7e] text-white"
                      : "bg-white text-slate-600"
                  }`}
                >
                  {mins}m
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional private note (energy, weights, wins)"
            className="w-full rounded-xl border border-[#dde6e8] bg-[#f9fbfb] px-3.5 py-2 text-xs outline-none focus:border-[#0f8b7e] focus:bg-white"
          />

          {myCrewId && (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#dde6e8] px-3 py-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={shareMoment}
                onChange={(e) => setShareMoment(e.target.checked)}
                className="h-4 w-4 accent-[#0f8b7e]"
              />
              <span>
                Also share a <strong>Gym Up Moment</strong> card to my Crew (explicit opt-in)
              </span>
            </label>
          )}

          <button
            type="submit"
            disabled={loggingWorkout || !title.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0f262e] py-2.5 text-sm font-bold text-white hover:bg-[#163844] disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4 text-teal-300" />
            {loggingWorkout ? "Saving..." : "Save Private Workout"}
          </button>

          {workoutBanner && (
            <p className="rounded-xl bg-[#e6f6f4] p-3 text-xs font-medium text-[#0f262e]">
              {workoutBanner}
            </p>
          )}
        </form>
      </section>

      {/* Quick Shortcuts & Clear End-of-Daily-Summary (Blueprint p.7: no attention traps!) */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onNavigate("discover")}
          className="flex items-center justify-between rounded-2xl border border-[#dde6e8] bg-white p-3.5 text-left hover:border-[#0f8b7e]"
        >
          <div>
            <p className="text-xs font-bold text-[#0f262e]">Abeokuta Gyms</p>
            <p className="text-[11px] text-slate-500">3 verified partners</p>
          </div>
          <ChevronRight className="h-4 w-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate("crew")}
          className="flex items-center justify-between rounded-2xl border border-[#dde6e8] bg-white p-3.5 text-left hover:border-[#0f8b7e]"
        >
          <div>
            <p className="text-xs font-bold text-[#0f262e]">4-Week Challenge</p>
            <p className="text-[11px] text-slate-500">Crew & offers</p>
          </div>
          <ChevronRight className="h-4 w-4 text-slate-400" />
        </button>
      </div>

      <div className="flex items-center justify-center gap-1.5 pt-2 text-xs text-slate-400">
        <Sparkles className="h-3.5 w-3.5 text-[#0f8b7e]" />
        <span>You&apos;re all caught up for today. Go enjoy your training or rest.</span>
      </div>
    </div>
  );
}
