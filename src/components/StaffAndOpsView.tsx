"use client";

import React, { useEffect, useState } from "react";
import {
  Building2,
  QrCode,
  ShieldCheck,
  Megaphone,
  CheckCircle2,
  XCircle,
  ClipboardList,
  Scale,
  Activity,
} from "lucide-react";
import { formatLagosDate, formatLagosDateTime, formatNgn } from "@/lib/format";

interface StaffData {
  gym: {
    id: string;
    name: string;
    area: string;
    openingHours: string;
    isClosed: boolean;
    verifiedAt: string;
  };
  visitRequests: Array<{
    id: string;
    preferredDate: string;
    note: string | null;
    status: string;
    user: { displayName: string; area: string };
    plan: { name: string; priceKobo: number } | null;
  }>;
  entitlements: Array<{
    id: string;
    planNameSnapshot: string;
    status: string;
    endAt: string;
    qrToken: string;
    user: { displayName: string; email: string };
  }>;
}

interface OpsData {
  featureFlags: Record<string, boolean>;
  metrics: {
    totalUsers: number;
    verifiedGyms: number;
    loggedWorkouts: number;
    loggedMeals: number;
  };
  reports: Array<{
    id: string;
    targetType: string;
    targetId: string;
    reason: string;
    severity: string;
    status: string;
    resolutionNote: string | null;
    createdAt: string;
    reporter: { displayName: string };
  }>;
  orders: Array<{
    id: string;
    kind: string;
    amountKobo: number;
    status: string;
    providerRef: string;
    createdAt: string;
    user: { displayName: string; email: string };
    program: { title: string } | null;
    gym: { name: string } | null;
  }>;
  auditEvents: Array<{
    id: string;
    action: string;
    targetType: string;
    createdAt: string;
    actor: { displayName: string; role: string } | null;
  }>;
}

export default function StaffAndOpsView({
  mode,
  onBack,
}: {
  mode: "STAFF" | "OPS";
  onBack: () => void;
}) {
  const [staffData, setStaffData] = useState<StaffData | null>(null);
  const [opsData, setOpsData] = useState<OpsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  // Staff controls
  const [qrInput, setQrInput] = useState("");
  const [qrResult, setQrResult] = useState<{
    valid: boolean;
    memberName?: string;
    planName?: string;
    reason?: string;
    note?: string;
  } | null>(null);
  const [annTitle, setAnnTitle] = useState("");
  const [annBody, setAnnBody] = useState("");
  const [hoursInput, setHoursInput] = useState("");

  async function load() {
    setError(null);
    if (mode === "STAFF") {
      const res = await fetch("/api/gyms/staff");
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Could not load Gym Staff Dashboard.");
        return;
      }
      setStaffData(d);
      setHoursInput(d.gym.openingHours);
    } else {
      const res = await fetch("/api/ops");
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Could not load Pilot Operations Console.");
        return;
      }
      setOpsData(d);
    }
  }

  useEffect(() => {
    load();
  }, [mode]);

  async function runStaffAction(payload: Record<string, unknown>, msg?: string) {
    const res = await fetch("/api/gyms/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (!res.ok) {
      setBanner(d.error || "Action failed.");
      return d;
    }
    if (msg) setBanner(msg);
    await load();
    return d;
  }

  async function runOpsAction(payload: Record<string, unknown>, msg: string) {
    const res = await fetch("/api/ops", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setBanner(msg);
      load();
    }
  }

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between rounded-3xl bg-[#0f262e] p-4 text-white">
        <div className="flex items-center gap-2.5">
          {mode === "STAFF" ? (
            <Building2 className="h-5 w-5 text-teal-300" />
          ) : (
            <Scale className="h-5 w-5 text-teal-300" />
          )}
          <div>
            <h1 className="text-base font-bold">
              {mode === "STAFF" ? "Gym Staff Desk (P0)" : "Pilot Operations & Audit"}
            </h1>
            <p className="text-xs text-teal-200">
              {mode === "STAFF"
                ? staffData?.gym.name || "Partner gym administration"
                : "Moderation queue, order reconciliation & audit trail"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white"
        >
          Back to App
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
          {error} Switch to the appropriate demo role in Account first.
        </div>
      )}

      {banner && (
        <div className="rounded-2xl border border-teal-200 bg-[#e6f6f4] p-3 text-xs font-medium text-[#0f262e]">
          {banner}
        </div>
      )}

      {/* GYM STAFF DASHBOARD */}
      {mode === "STAFF" && staffData && (
        <>
          <div className="flex items-start gap-2 rounded-2xl border border-teal-200 bg-[#e6f6f4] p-3 text-xs text-[#0f262e]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0f8b7e]" />
            <span>
              <strong>Privacy Boundary Active:</strong> You can view access eligibility and visit
              leads for <strong>{staffData.gym.name}</strong> only. Member workouts, body
              measurements, and scanned calorie logs are strictly invisible to gym staff.
            </span>
          </div>

          {/* QR / Access Entitlement Validator */}
          <section className="space-y-3 rounded-3xl border border-[#dde6e8] bg-white p-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#0f262e]">
              <QrCode className="h-4 w-4 text-[#0f8b7e]" /> Validate Member Access Token
            </h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                placeholder="Enter member QR token (e.g. OLUMO-XXXX)"
                className="flex-1 rounded-xl border border-[#dde6e8] px-3 py-2 font-mono text-xs uppercase"
              />
              <button
                type="button"
                onClick={async () => {
                  const res = await runStaffAction({
                    action: "VALIDATE_QR",
                    qrToken: qrInput,
                  });
                  if (res) setQrResult(res);
                }}
                className="rounded-xl bg-[#0f8b7e] px-4 py-2 text-xs font-bold text-white"
              >
                Verify
              </button>
            </div>

            {qrResult && (
              <div
                className={`flex items-start gap-2 rounded-2xl p-3 text-xs ${
                  qrResult.valid
                    ? "bg-emerald-50 text-emerald-900"
                    : "bg-rose-50 text-rose-800"
                }`}
              >
                {qrResult.valid ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                )}
                <div>
                  {qrResult.valid ? (
                    <>
                      <p className="font-bold">
                        ACTIVE ACCESS — {qrResult.memberName} ({qrResult.planName})
                      </p>
                      <p className="mt-0.5 text-[11px]">{qrResult.note}</p>
                    </>
                  ) : (
                    <p>{qrResult.reason}</p>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-1.5 pt-1">
              <p className="text-[11px] font-bold uppercase text-slate-400">
                Active Member Roster ({staffData.entitlements.length})
              </p>
              {staffData.entitlements.map((e) => (
                <div
                  key={e.id}
                  className="flex items-center justify-between rounded-xl bg-[#f4f7f7] px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-bold text-[#0f262e]">{e.user.displayName}</p>
                    <p className="text-[10px] text-slate-500">
                      {e.planNameSnapshot} · Ends {formatLagosDate(e.endAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQrInput(e.qrToken)}
                    className="rounded-lg bg-white px-2 py-1 font-mono text-[10px] font-bold text-[#0f8b7e] shadow-2xs"
                  >
                    {e.qrToken}
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* First-Visit Leads */}
          <section className="space-y-2.5 rounded-3xl border border-[#dde6e8] bg-white p-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#0f262e]">
              <ClipboardList className="h-4 w-4 text-[#0f8b7e]" /> Visit Inquiries (
              {staffData.visitRequests.length})
            </h2>
            {staffData.visitRequests.length === 0 ? (
              <p className="text-xs text-slate-500">
                No visit inquiries yet. Requests submitted on Discover appear here immediately.
              </p>
            ) : (
              staffData.visitRequests.map((v) => (
                <div
                  key={v.id}
                  className="rounded-2xl border border-[#eef3f4] bg-[#fbfdfd] p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#0f262e]">{v.user.displayName}</span>
                    <span className="rounded-full bg-[#e6f6f4] px-2 py-0.5 text-[10px] font-bold text-[#0f8b7e]">
                      {v.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-slate-500">
                    Preferred date: {v.preferredDate} · {v.plan?.name || "General visit"}
                  </p>
                  {v.note && <p className="mt-1 italic text-slate-600">&ldquo;{v.note}&rdquo;</p>}
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        runStaffAction(
                          { action: "UPDATE_VISIT", visitId: v.id, status: "CONFIRMED" },
                          "Visit confirmed."
                        )
                      }
                      className="rounded-lg bg-[#0f8b7e] px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      Confirm Visit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runStaffAction(
                          { action: "UPDATE_VISIT", visitId: v.id, status: "VISITED" },
                          "Marked as arrived & visited."
                        )
                      }
                      className="rounded-lg bg-[#0f262e] px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      Mark Arrived
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>

          {/* Post Announcement & Listing Status */}
          <section className="space-y-3 rounded-3xl border border-[#dde6e8] bg-white p-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#0f262e]">
              <Megaphone className="h-4 w-4 text-[#0f8b7e]" /> Crew Announcement & Listing Hours
            </h2>
            <div className="space-y-2">
              <input
                type="text"
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Announcement headline"
                className="w-full rounded-xl border border-[#dde6e8] px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                placeholder="Share schedule updates, classes, or generator status..."
                className="w-full rounded-xl border border-[#dde6e8] px-3 py-2 text-xs"
              />
              <button
                type="button"
                disabled={!annTitle.trim() || !annBody.trim()}
                onClick={async () => {
                  await runStaffAction(
                    { action: "POST_ANNOUNCEMENT", title: annTitle, body: annBody },
                    "Pinned announcement published to your Gym Crew."
                  );
                  setAnnTitle("");
                  setAnnBody("");
                }}
                className="rounded-xl bg-[#0f262e] px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
              >
                Publish Pinned Announcement
              </button>
            </div>

            <div className="border-t border-[#eef3f4] pt-3">
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Verified Opening Hours
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={hoursInput}
                  onChange={(e) => setHoursInput(e.target.value)}
                  className="flex-1 rounded-xl border border-[#dde6e8] px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    runStaffAction(
                      { action: "UPDATE_LISTING", openingHours: hoursInput },
                      "Listing hours & verification timestamp updated."
                    )
                  }
                  className="rounded-xl bg-[#e6f6f4] px-3 py-2 text-xs font-bold text-[#0f8b7e]"
                >
                  Save
                </button>
              </div>
              <button
                type="button"
                onClick={() =>
                  runStaffAction(
                    { action: "UPDATE_LISTING", isClosed: !staffData.gym.isClosed },
                    staffData.gym.isClosed
                      ? "Gym reopened for visit requests."
                      : "Gym marked closed — new requests paused immediately."
                  )
                }
                className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700"
              >
                {staffData.gym.isClosed ? "Reopen Listing" : "Emergency Pause / Mark Closed"}
              </button>
            </div>
          </section>
        </>
      )}

      {/* OPERATOR CONSOLE */}
      {mode === "OPS" && opsData && (
        <>
          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              { label: "Users", val: opsData.metrics.totalUsers },
              { label: "Gyms", val: opsData.metrics.verifiedGyms },
              { label: "Workouts", val: opsData.metrics.loggedWorkouts },
              { label: "Meals", val: opsData.metrics.loggedMeals },
            ].map((m) => (
              <div
                key={m.label}
                className="rounded-2xl border border-[#dde6e8] bg-white p-3"
              >
                <span className="block text-[10px] text-slate-400">{m.label}</span>
                <strong className="text-lg font-extrabold text-[#0f262e]">{m.val}</strong>
              </div>
            ))}
          </div>

          {/* Feature Switches */}
          <section className="rounded-3xl border border-[#dde6e8] bg-white p-4">
            <h2 className="mb-2 text-sm font-bold text-[#0f262e]">
              Runtime Feature Switches (Blueprint p.17)
            </h2>
            <div className="flex flex-wrap gap-2">
              {Object.entries(opsData.featureFlags).map(([k, v]) => (
                <span
                  key={k}
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    v ? "bg-[#e6f6f4] text-[#0f8b7e]" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {k}: {v ? "ON" : "GATED OFF"}
                </span>
              ))}
            </div>
          </section>

          {/* Moderation Queue */}
          <section className="space-y-2 rounded-3xl border border-[#dde6e8] bg-white p-4">
            <h2 className="text-sm font-bold text-[#0f262e]">
              Moderation Reports ({opsData.reports.length})
            </h2>
            {opsData.reports.length === 0 ? (
              <p className="text-xs text-slate-500">No open moderation reports.</p>
            ) : (
              opsData.reports.map((r) => (
                <div
                  key={r.id}
                  className="rounded-2xl border border-[#eef3f4] bg-[#fbfdfd] p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#0f262e]">
                      {r.severity} · {r.targetType}
                    </span>
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      {r.status}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-700">{r.reason}</p>
                  <p className="mt-0.5 text-[10px] text-slate-400">
                    Reported by {r.reporter.displayName} · {formatLagosDateTime(r.createdAt)}
                  </p>
                  {r.status === "OPEN" && (
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          runOpsAction(
                            {
                              action: "RESOLVE_REPORT",
                              reportId: r.id,
                              status: "RESOLVED",
                              resolutionNote: "Reviewed & hidden per community guidelines",
                              hidePost: true,
                            },
                            "Report resolved and content hidden."
                          )
                        }
                        className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white"
                      >
                        Resolve & Hide Content
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runOpsAction(
                            {
                              action: "RESOLVE_REPORT",
                              reportId: r.id,
                              status: "DISMISSED",
                              resolutionNote: "No violation found",
                            },
                            "Report dismissed."
                          )
                        }
                        className="rounded-lg bg-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-700"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </section>

          {/* Order Reconciliation */}
          <section className="space-y-2 rounded-3xl border border-[#dde6e8] bg-white p-4">
            <h2 className="text-sm font-bold text-[#0f262e]">
              Order & Payment Reconciliation ({opsData.orders.length})
            </h2>
            {opsData.orders.length === 0 ? (
              <p className="text-xs text-slate-500">No pilot orders recorded yet.</p>
            ) : (
              opsData.orders.map((o) => (
                <div
                  key={o.id}
                  className="flex items-center justify-between rounded-2xl bg-[#f4f7f7] p-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-[#0f262e]">
                      {o.program?.title || o.gym?.name || o.kind} · {formatNgn(o.amountKobo)}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {o.user.displayName} · Ref {o.providerRef} · Status: <strong>{o.status}</strong>
                    </p>
                  </div>
                  {o.status === "PENDING" && (
                    <button
                      type="button"
                      onClick={() =>
                        runOpsAction(
                          { action: "UPDATE_ORDER_STATUS", orderId: o.id, status: "PAID" },
                          `Order ${o.providerRef} reconciled as PAID.`
                        )
                      }
                      className="rounded-lg bg-[#0f8b7e] px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      Verify Paid
                    </button>
                  )}
                </div>
              ))
            )}
          </section>

          {/* Audit Trail */}
          <section className="space-y-1.5 rounded-3xl border border-[#dde6e8] bg-white p-4">
            <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#0f262e]">
              <Activity className="h-4 w-4 text-[#0f8b7e]" /> Audit Trail (Latest 40)
            </h2>
            {opsData.auditEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between border-b border-[#f0f4f5] py-1.5 text-[11px] last:border-0"
              >
                <span>
                  <strong className="text-[#0f262e]">{ev.action}</strong>{" "}
                  <span className="text-slate-500">
                    ({ev.targetType}) · {ev.actor?.displayName || "System"}
                  </span>
                </span>
                <span className="text-[10px] text-slate-400">
                  {formatLagosDateTime(ev.createdAt)}
                </span>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
