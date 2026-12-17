"use client";

import React, { useState } from "react";
import {
  QrCode,
  ShieldCheck,
  Download,
  UserCog,
  Bell,
  HeartHandshake,
  Trash2,
  CheckCircle2,
  Phone,
} from "lucide-react";
import type { MeResponse } from "@/types/app";
import { formatLagosDate, formatNgn } from "@/lib/format";

interface Props {
  me: MeResponse;
  onRefreshMe: () => void;
  onOpenRoleWorkspace: (workspace: "STAFF" | "OPS") => void;
}

export default function AccountView({
  me,
  onRefreshMe,
  onOpenRoleWorkspace,
}: Props) {
  const user = me.user!;
  const [weeklySessionGoal, setWeeklySessionGoal] = useState(user.weeklySessionGoal);
  const [dailyCalorieGoal, setDailyCalorieGoal] = useState(
    user.dailyCalorieGoal ? String(user.dailyCalorieGoal) : ""
  );
  const [dailyProteinGoalG, setDailyProteinGoalG] = useState(
    user.dailyProteinGoalG ? String(user.dailyProteinGoalG) : ""
  );
  const [primaryGoal, setPrimaryGoal] = useState(user.primaryGoal);
  const [quietHoursStart, setQuietHoursStart] = useState(user.quietHoursStart);
  const [quietHoursEnd, setQuietHoursEnd] = useState(user.quietHoursEnd);
  const [workoutReminders, setWorkoutReminders] = useState(user.workoutReminders);
  const [marketingConsent, setMarketingConsent] = useState(user.marketingConsent);
  const [comebackMode, setComebackMode] = useState(user.comebackModeActive);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function savePreferences(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          primaryGoal,
          weeklySessionGoal: Number(weeklySessionGoal),
          dailyCalorieGoal: dailyCalorieGoal.trim() ? Number(dailyCalorieGoal) : null,
          dailyProteinGoalG: dailyProteinGoalG.trim() ? Number(dailyProteinGoalG) : null,
          quietHoursStart,
          quietHoursEnd,
          workoutReminders,
          marketingConsent,
          comebackModeActive: comebackMode,
        }),
      });
      if (res.ok) {
        setFeedback("Preferences & privacy controls updated.");
        onRefreshMe();
      } else {
        const d = await res.json();
        setFeedback(d.error || "Could not update preferences.");
      }
    } finally {
      setSaving(false);
    }
  }

  async function switchDemoAccount(email: string) {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, demoSwitch: true }),
    });
    if (res.ok) {
      onRefreshMe();
    }
  }

  async function toggleDeletionRequest() {
    const requesting = !user.deletionRequestedAt;
    await fetch("/api/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestDeletion: requesting }),
    });
    onRefreshMe();
  }

  return (
    <div className="space-y-4 pb-6">
      {/* Pilot Role Switcher (for testing Member, Gym Staff, Creator, Operator journeys) */}
      <section className="rounded-3xl border border-teal-200 bg-[#e6f6f4] p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold text-[#0f262e]">
              <UserCog className="h-4 w-4 text-[#0f8b7e]" />
              Abeokuta Pilot Demo Role Switcher
            </p>
            <p className="mt-0.5 text-[11px] text-slate-600">
              Active account: <strong>{user.displayName}</strong> ({user.role})
            </p>
          </div>
          {user.role === "GYM_STAFF" && (
            <button
              type="button"
              onClick={() => onOpenRoleWorkspace("STAFF")}
              className="rounded-xl bg-[#0f262e] px-3 py-1.5 text-xs font-bold text-white"
            >
              Open Gym Staff Desk
            </button>
          )}
          {user.role === "OPERATOR" && (
            <button
              type="button"
              onClick={() => onOpenRoleWorkspace("OPS")}
              className="rounded-xl bg-[#0f262e] px-3 py-1.5 text-xs font-bold text-white"
            >
              Open Pilot Ops
            </button>
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          {(me.demoAccounts || []).map((acc) => (
            <button
              key={acc.id}
              type="button"
              onClick={() => switchDemoAccount(acc.email)}
              className={`rounded-2xl border px-3 py-2 text-left text-xs transition ${
                acc.email === user.email
                  ? "border-[#0f262e] bg-[#0f262e] text-white"
                  : "border-[#c7e4e0] bg-white text-[#0f262e] hover:border-[#0f8b7e]"
              }`}
            >
              <span className="block font-bold">{acc.role.replace("_", " ")}</span>
              <span className="block truncate text-[10px] opacity-80">{acc.displayName}</span>
            </button>
          ))}
        </div>
      </section>

      {/* ACTIVE MEMBERSHIP & QR ENTITLEMENT PASS (Blueprint p.9 & Flow E) */}
      <section className="rounded-3xl border border-[#dde6e8] bg-white p-4">
        <h2 className="flex items-center gap-2 text-sm font-bold text-[#0f262e]">
          <QrCode className="h-4 w-4 text-[#0f8b7e]" />
          Gym Membership & Access Pass
        </h2>

        {(me.entitlements || []).length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">
            No active gym entitlement linked yet. Visit Discover to compare Abeokuta partner gyms.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {(me.entitlements || []).map((ent) => (
              <div
                key={ent.id}
                className="rounded-2xl bg-[#0f262e] p-4 text-white"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="rounded-full bg-teal-500/20 px-2 py-0.5 text-[10px] font-bold text-teal-200">
                      {ent.status}
                    </span>
                    <h3 className="mt-1.5 text-sm font-bold">{ent.gym.name}</h3>
                    <p className="text-xs text-slate-300">
                      {ent.planNameSnapshot} · {formatNgn(ent.priceKoboSnapshot)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white px-3 py-2 text-center text-[#0f262e]">
                    <span className="block text-[9px] font-bold uppercase text-slate-400">
                      Access Token
                    </span>
                    <span className="font-mono text-xs font-extrabold">{ent.qrToken}</span>
                  </div>
                </div>
                <p className="mt-3 text-[11px] text-slate-300">
                  Valid {formatLagosDate(ent.startAt)} → {formatLagosDate(ent.endAt)} (Africa/Lagos)
                </p>
                <p className="mt-1 flex items-center gap-1 text-[11px] text-teal-200">
                  <Phone className="h-3 w-3" /> Arrival support / manual roster backup:{" "}
                  {ent.gym.managerContact}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* GOALS, OPTIONAL CALORIE TARGET & COMEBACK MODE */}
      <form
        onSubmit={savePreferences}
        className="space-y-3 rounded-3xl border border-[#dde6e8] bg-white p-4"
      >
        <h2 className="text-sm font-bold text-[#0f262e]">
          Goals, Optional Calorie Target & Notifications
        </h2>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Primary Goal</label>
          <input
            type="text"
            value={primaryGoal}
            onChange={(e) => setPrimaryGoal(e.target.value)}
            className="w-full rounded-xl border border-[#dde6e8] px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Sessions / week
            </label>
            <input
              type="number"
              min={1}
              max={7}
              value={weeklySessionGoal}
              onChange={(e) => setWeeklySessionGoal(Number(e.target.value))}
              className="w-full rounded-xl border border-[#dde6e8] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Calorie goal (opt.)
            </label>
            <input
              type="number"
              min={1000}
              max={6000}
              placeholder="Optional"
              value={dailyCalorieGoal}
              onChange={(e) => setDailyCalorieGoal(e.target.value)}
              className="w-full rounded-xl border border-[#dde6e8] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Protein g (opt.)
            </label>
            <input
              type="number"
              min={20}
              max={350}
              placeholder="Optional"
              value={dailyProteinGoalG}
              onChange={(e) => setDailyProteinGoalG(e.target.value)}
              className="w-full rounded-xl border border-[#dde6e8] px-3 py-2 text-sm"
            />
          </div>
        </div>

        <p className="text-[11px] text-slate-400">
          Leave calorie or protein targets blank if you prefer mindful tracking without daily
          numbers. Gym Up never prescribes a universal calorie target.
        </p>

        <label className="flex cursor-pointer items-center justify-between rounded-2xl bg-[#f4f7f7] p-3 text-xs">
          <span className="flex items-center gap-2 font-semibold text-[#0f262e]">
            <HeartHandshake className="h-4 w-4 text-[#0f8b7e]" />
            Comeback Mode (flexible recovery without guilt)
          </span>
          <input
            type="checkbox"
            checked={comebackMode}
            onChange={(e) => setComebackMode(e.target.checked)}
            className="h-4 w-4 accent-[#0f8b7e]"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
              <Bell className="h-3 w-3" /> Quiet hours start
            </label>
            <input
              type="time"
              value={quietHoursStart}
              onChange={(e) => setQuietHoursStart(e.target.value)}
              className="w-full rounded-xl border border-[#dde6e8] px-3 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Quiet hours end
            </label>
            <input
              type="time"
              value={quietHoursEnd}
              onChange={(e) => setQuietHoursEnd(e.target.value)}
              className="w-full rounded-xl border border-[#dde6e8] px-3 py-1.5 text-xs"
            />
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={workoutReminders}
            onChange={(e) => setWorkoutReminders(e.target.checked)}
            className="h-4 w-4 accent-[#0f8b7e]"
          />
          Optional workout reminders (never shames rest days)
        </label>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={marketingConsent}
            onChange={(e) => setMarketingConsent(e.target.checked)}
            className="h-4 w-4 accent-[#0f8b7e]"
          />
          Separate marketing updates consent (NDPA 2023)
        </label>

        {feedback && (
          <p className="flex items-center gap-1.5 rounded-xl bg-[#e6f6f4] p-2.5 text-xs font-medium text-[#0f262e]">
            <CheckCircle2 className="h-4 w-4 text-[#0f8b7e]" />
            {feedback}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-xl bg-[#0f262e] py-2.5 text-xs font-bold text-white"
        >
          {saving ? "Saving..." : "Save Settings"}
        </button>
      </form>

      {/* PRIVACY, PORTABLE EXPORT & DELETION (NDPA 2023) */}
      <section className="space-y-2.5 rounded-3xl border border-[#dde6e8] bg-white p-4">
        <h2 className="flex items-center gap-2 text-sm font-bold text-[#0f262e]">
          <ShieldCheck className="h-4 w-4 text-[#0f8b7e]" />
          Privacy & Data Control (NDPA 2023)
        </h2>
        <p className="text-xs text-slate-500">
          Your workouts and Scan & Track Calorie logs are private by default and excluded from ad
          targeting, gym staff views, and sponsor reports.
        </p>
        <div className="flex flex-wrap gap-2">
          <a
            href="/api/account/export"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#e6f6f4] px-3.5 py-2 text-xs font-bold text-[#0f8b7e]"
          >
            <Download className="h-3.5 w-3.5" /> Download Personal Export (JSON)
          </a>
          <button
            type="button"
            onClick={toggleDeletionRequest}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {user.deletionRequestedAt ? "Cancel Deletion Request" : "Request Account Deletion"}
          </button>
        </div>
        {user.deletionRequestedAt && (
          <p className="text-xs text-rose-600">
            Account deletion requested on {formatLagosDate(user.deletionRequestedAt)}. You can
            cancel above before processing completes.
          </p>
        )}
      </section>
    </div>
  );
}
