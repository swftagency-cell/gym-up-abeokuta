"use client";

import React, { useEffect, useState } from "react";
import {
  Lock,
  Dumbbell,
  Flame,
  Award,
  Download,
  Trash2,
  Camera,
} from "lucide-react";
import { formatLagosDateTime } from "@/lib/format";

interface WorkoutRecord {
  id: string;
  title: string;
  category: string;
  durationMin: number;
  note: string | null;
  performedAt: string;
  visibility: string;
}

interface MealLogRecord {
  id: string;
  mealType: string;
  source: string;
  totalCaloriesKcal: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatG: number;
  loggedAt: string;
  items: Array<{ id: string; name: string; quantity: number; unitLabel: string }>;
}

interface XpEntryRecord {
  id: string;
  amount: number;
  sourceEventType: string;
  note: string;
  createdAt: string;
}

interface MilestoneRecord {
  id: string;
  code: string;
  title: string;
  description: string;
  achievedAt: string;
}

const ACHIEVEMENT_CATALOGUE = [
  { code: "FIRST_REP", title: "First Rep", desc: "First saved workout" },
  { code: "CONSISTENCY_CHAMPION", title: "Consistency Champion", desc: "Meets weekly goal for 4 weeks" },
  { code: "STRONGER_EVERY_DAY", title: "Stronger Every Day", desc: "Comparable personal record confirmed" },
  { code: "TRAINING_TOGETHER", title: "Training Together", desc: "5 shared sessions with opt-in friends" },
  { code: "COMMUNITY_CHAMPION", title: "Community Champion", desc: "Completes a defined community challenge" },
  { code: "CLUB_100", title: "100 Club", desc: "100 eligible logged sessions" },
];

export default function JourneyView({
  onRefreshMe,
  onOpenScanner,
}: {
  onRefreshMe: () => void;
  onOpenScanner: () => void;
}) {
  const [tab, setTab] = useState<"WORKOUTS" | "NUTRITION" | "MILESTONES">("WORKOUTS");
  const [workouts, setWorkouts] = useState<WorkoutRecord[]>([]);
  const [meals, setMeals] = useState<MealLogRecord[]>([]);
  const [xpEntries, setXpEntries] = useState<XpEntryRecord[]>([]);
  const [milestones, setMilestones] = useState<MilestoneRecord[]>([]);
  const [totalXp, setTotalXp] = useState(0);
  const [loading, setLoading] = useState(true);

  async function loadJourney() {
    setLoading(true);
    try {
      const [wRes, mRes] = await Promise.all([
        fetch("/api/workouts"),
        fetch("/api/nutrition/meals?days=14"),
      ]);
      if (wRes.ok) {
        const w = await wRes.json();
        setWorkouts(w.workouts || []);
        setXpEntries(w.xpEntries || []);
        setMilestones(w.milestones || []);
        setTotalXp(w.totalXp || 0);
      }
      if (mRes.ok) {
        const m = await mRes.json();
        setMeals(m.recentMeals || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadJourney();
  }, []);

  async function deleteWorkout(id: string) {
    await fetch(`/api/workouts/${id}`, { method: "DELETE" });
    await loadJourney();
    onRefreshMe();
  }

  async function deleteMeal(id: string) {
    await fetch(`/api/nutrition/meals/${id}`, { method: "DELETE" });
    await loadJourney();
    onRefreshMe();
  }

  const earnedCodes = new Set(milestones.map((m) => m.code));

  return (
    <div className="space-y-4 pb-6">
      {/* Private Record Banner (Blueprint p.15) */}
      <section className="flex items-start justify-between gap-3 rounded-3xl bg-[#0f262e] p-4 text-white">
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-white/10">
            <Lock className="h-4 w-4 text-teal-300" />
          </div>
          <div>
            <h1 className="text-base font-bold">Your Private Fitness Journey</h1>
            <p className="mt-0.5 text-xs text-slate-300">
              Workouts and scanned meals stay private even when gym staff validate your membership.
              Missing days show as missing, never zero.
            </p>
          </div>
        </div>
        <a
          href="/api/account/export"
          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/25"
        >
          <Download className="h-3.5 w-3.5" /> Export
        </a>
      </section>

      {/* Sub-tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[#dde6e8] bg-white p-1.5">
        <button
          type="button"
          onClick={() => setTab("WORKOUTS")}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold ${
            tab === "WORKOUTS" ? "bg-[#0f262e] text-white" : "text-slate-600"
          }`}
        >
          <Dumbbell className="h-3.5 w-3.5" /> Workouts ({workouts.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("NUTRITION")}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold ${
            tab === "NUTRITION" ? "bg-[#0f8b7e] text-white" : "text-slate-600"
          }`}
        >
          <Flame className="h-3.5 w-3.5" /> Calories ({meals.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("MILESTONES")}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold ${
            tab === "MILESTONES" ? "bg-[#0f262e] text-white" : "text-slate-600"
          }`}
        >
          <Award className="h-3.5 w-3.5" /> XP & Badges
        </button>
      </div>

      {loading ? (
        <div className="rounded-3xl bg-white p-8 text-center text-sm text-slate-500">
          Loading private history...
        </div>
      ) : (
        <>
          {tab === "WORKOUTS" && (
            <div className="space-y-2.5">
              {workouts.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-[#b9d4d1] bg-white p-6 text-center text-xs text-slate-500">
                  No workouts logged yet. Log your first session on Today to earn the First Rep
                  milestone!
                </div>
              ) : (
                workouts.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-start justify-between gap-2 rounded-2xl border border-[#dde6e8] bg-white p-3.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-[#e6f6f4] px-2 py-0.5 text-[10px] font-bold text-[#0f8b7e]">
                          {w.category}
                        </span>
                        <span className="text-xs font-semibold text-slate-500">
                          {w.durationMin} min
                        </span>
                        <span className="text-[10px] text-slate-400">
                          · {w.visibility}
                        </span>
                      </div>
                      <h3 className="mt-1 text-sm font-bold text-[#0f262e]">{w.title}</h3>
                      {w.note && <p className="mt-0.5 text-xs text-slate-600">{w.note}</p>}
                      <p className="mt-1 text-[10px] text-slate-400">
                        {formatLagosDateTime(w.performedAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteWorkout(w.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
                      title="Delete workout (recalculates XP)"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "NUTRITION" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-2xl border border-[#dde6e8] bg-white p-3.5">
                <div>
                  <p className="text-xs font-bold text-[#0f262e]">
                    14-Day Private Calorie & Macro Log
                  </p>
                  <p className="text-[11px] text-slate-500">
                    All estimates confirmed by you · Exportable anytime
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenScanner}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#0f8b7e] px-3 py-1.5 text-xs font-bold text-white"
                >
                  <Camera className="h-3.5 w-3.5" /> Scan Meal
                </button>
              </div>

              {meals.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-[#b9d4d1] bg-white p-6 text-center text-xs text-slate-500">
                  No meals logged in the past 14 days. Tap Scan Meal to log with AI Photo, Barcode,
                  or the Nigerian Food Library.
                </div>
              ) : (
                meals.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-start justify-between gap-2 rounded-2xl border border-[#dde6e8] bg-white p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-[#e6f6f4] px-2 py-0.5 text-[10px] font-bold text-[#0f8b7e]">
                          {m.mealType}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {m.source.replace("_", " ")}
                        </span>
                        <span className="text-xs font-extrabold text-[#0f262e]">
                          {m.totalCaloriesKcal} kcal
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-700">
                        {m.items.map((i) => `${i.quantity}× ${i.name}`).join(" + ")}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Protein {m.totalProteinG}g · Carbs {m.totalCarbsG}g · Fat {m.totalFatG}g ·{" "}
                        {formatLagosDateTime(m.loggedAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteMeal(m.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "MILESTONES" && (
            <div className="space-y-4">
              <div className="rounded-3xl border border-[#dde6e8] bg-white p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0f262e]">Achievement Catalogue</h3>
                  <span className="rounded-full bg-[#0f262e] px-3 py-1 text-xs font-bold text-teal-200">
                    {totalXp} Non-Cash XP
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {ACHIEVEMENT_CATALOGUE.map((a) => {
                    const unlocked = earnedCodes.has(a.code);
                    return (
                      <div
                        key={a.code}
                        className={`rounded-2xl border p-3 ${
                          unlocked
                            ? "border-[#0f8b7e] bg-[#e6f6f4]"
                            : "border-[#eef3f4] bg-[#f9fbfb] opacity-70"
                        }`}
                      >
                        <p className="text-xs font-bold text-[#0f262e]">{a.title}</p>
                        <p className="mt-0.5 text-[11px] text-slate-600">{a.desc}</p>
                        <span className="mt-1.5 inline-block text-[10px] font-bold text-[#0f8b7e]">
                          {unlocked ? "Unlocked" : "In progress"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-3xl border border-[#dde6e8] bg-white p-4">
                <h3 className="mb-2 text-sm font-bold text-[#0f262e]">
                  Auditable XP Ledger (Append-Only)
                </h3>
                <div className="space-y-2">
                  {xpEntries.map((x) => (
                    <div
                      key={x.id}
                      className="flex items-center justify-between border-b border-[#f0f4f5] py-2 text-xs last:border-0"
                    >
                      <div>
                        <p className="font-semibold text-[#0f262e]">{x.note}</p>
                        <p className="text-[10px] text-slate-400">
                          {x.sourceEventType} · {formatLagosDateTime(x.createdAt)}
                        </p>
                      </div>
                      <span
                        className={`font-extrabold ${
                          x.amount >= 0 ? "text-[#0f8b7e]" : "text-rose-600"
                        }`}
                      >
                        {x.amount >= 0 ? `+${x.amount}` : x.amount} XP
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
