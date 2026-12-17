"use client";

import React, { useEffect, useState } from "react";
import {
  MapPin,
  Clock,
  CheckCircle2,
  ShieldCheck,
  Search,
  Calendar,
  AlertTriangle,
  Sparkles,
  BookOpen,
  BadgeCheck,
} from "lucide-react";
import { formatNgn, formatLagosDate } from "@/lib/format";

interface GymPlan {
  id: string;
  name: string;
  durationDays: number;
  priceKobo: number;
  joiningFeeKobo: number;
  accessRestrictions: string;
}

interface GymRecord {
  id: string;
  slug: string;
  name: string;
  area: string;
  address: string;
  managerName: string;
  managerContact: string;
  openingHours: string;
  equipment: string[];
  amenities: string[];
  womenOnlySessions: string | null;
  accessibilityNotes: string | null;
  beginnerInduction: boolean;
  cancellationTerms: string;
  description: string;
  isClosed: boolean;
  verifiedAt: string;
  plans: GymPlan[];
  lowestMonthlyKobo: number;
}

interface CreatorProgram {
  id: string;
  title: string;
  summary: string;
  audience: string;
  prerequisites: string;
  durationWeeks: number;
  equipmentNeeded: string;
  deliveryFormat: string;
  accessPeriod: string;
  supportPromise: string;
  priceKobo: number;
  refundPolicy: string;
  versionDate: string;
  allergenDisclaimer: string | null;
  isNutritionRelated: boolean;
  samplePreview: string[];
}

interface CreatorRecord {
  id: string;
  displayName: string;
  area: string;
  bio: string;
  areaOfPractice: string;
  identityVerified: boolean;
  qualificationsChecked: string;
  qualificationNote: string;
  sampleTipTitle: string;
  sampleTipBody: string;
  programs: CreatorProgram[];
}

export default function DiscoverView() {
  const [subTab, setSubTab] = useState<"GYMS" | "CREATORS">("GYMS");

  // Gyms state
  const [gyms, setGyms] = useState<GymRecord[]>([]);
  const [areaFilter, setAreaFilter] = useState("");
  const [maxBudget, setMaxBudget] = useState<string>("");
  const [womenOnly, setWomenOnly] = useState(false);
  const [loadingGyms, setLoadingGyms] = useState(true);

  // Visit request modal state
  const [selectedGym, setSelectedGym] = useState<GymRecord | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<string>("");
  const [preferredDate, setPreferredDate] = useState<string>(
    new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [visitNote, setVisitNote] = useState("");
  const [visitFeedback, setVisitFeedback] = useState<string | null>(null);
  const [submittingVisit, setSubmittingVisit] = useState(false);

  // Creators state
  const [creators, setCreators] = useState<CreatorRecord[]>([]);
  const [liveCheckoutEnabled, setLiveCheckoutEnabled] = useState(false);
  const [selectedProgram, setSelectedProgram] = useState<{
    creatorName: string;
    program: CreatorProgram;
  } | null>(null);
  const [suitabilityChecked, setSuitabilityChecked] = useState(false);
  const [orderMessage, setOrderMessage] = useState<string | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);

  async function loadGyms() {
    setLoadingGyms(true);
    const params = new URLSearchParams();
    if (areaFilter) params.set("area", areaFilter);
    if (maxBudget) params.set("maxBudgetNgn", maxBudget);
    if (womenOnly) params.set("womenOnly", "true");
    try {
      const res = await fetch(`/api/gyms?${params.toString()}`);
      const d = await res.json();
      setGyms(d.gyms || []);
    } finally {
      setLoadingGyms(false);
    }
  }

  async function loadCreators() {
    const res = await fetch("/api/creators");
    if (res.ok) {
      const d = await res.json();
      setCreators(d.creators || []);
      setLiveCheckoutEnabled(Boolean(d.liveCheckoutEnabled));
    }
  }

  useEffect(() => {
    loadGyms();
  }, [areaFilter, maxBudget, womenOnly]);

  useEffect(() => {
    loadCreators();
  }, []);

  async function handleVisitSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedGym) return;
    setSubmittingVisit(true);
    setVisitFeedback(null);
    try {
      const res = await fetch(`/api/gyms/${selectedGym.slug}/visit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: selectedPlanId || undefined,
          preferredDate,
          note: visitNote,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setVisitFeedback(d.error || "Could not submit visit request.");
        return;
      }
      setVisitFeedback(
        `Visit request sent to ${selectedGym.name}! Manager ${selectedGym.managerName} (${selectedGym.managerContact}) will confirm on the Gym Staff Dashboard.`
      );
      setVisitNote("");
    } finally {
      setSubmittingVisit(false);
    }
  }

  async function handleProgramOrder() {
    if (!selectedProgram || !suitabilityChecked) return;
    setSubmittingOrder(true);
    setOrderMessage(null);
    try {
      const res = await fetch("/api/creators", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          programId: selectedProgram.program.id,
          suitabilityConfirmed: true,
        }),
      });
      const d = await res.json();
      setOrderMessage(d.message || d.error || "Request submitted.");
    } finally {
      setSubmittingOrder(false);
    }
  }

  return (
    <div className="space-y-4 pb-6">
      {/* Sub-navigation */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#dde6e8] bg-white p-1.5">
        <button
          type="button"
          onClick={() => setSubTab("GYMS")}
          className={`rounded-xl py-2 text-xs font-bold transition ${
            subTab === "GYMS"
              ? "bg-[#0f262e] text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Verified Gyms (Abeokuta)
        </button>
        <button
          type="button"
          onClick={() => setSubTab("CREATORS")}
          className={`rounded-xl py-2 text-xs font-bold transition ${
            subTab === "CREATORS"
              ? "bg-[#0f262e] text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Creators & Programs
        </button>
      </div>

      {/* GYMS DISCOVERY */}
      {subTab === "GYMS" && (
        <>
          <div className="space-y-2.5 rounded-3xl border border-[#dde6e8] bg-white p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={areaFilter}
                onChange={(e) => setAreaFilter(e.target.value)}
                placeholder="Enter Abeokuta area (Kuto, Ibara GRA, Panseke) — no GPS needed"
                className="w-full rounded-xl border border-[#dde6e8] bg-[#f9fbfb] py-2 pl-9 pr-3 text-sm outline-none focus:border-[#0f8b7e] focus:bg-white"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {[
                { val: "", label: "Any budget" },
                { val: "15000", label: "≤ NGN 15,000" },
                { val: "20000", label: "≤ NGN 20,000" },
              ].map((b) => (
                <button
                  key={b.label}
                  type="button"
                  onClick={() => setMaxBudget(b.val)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    maxBudget === b.val
                      ? "bg-[#0f8b7e] text-white"
                      : "bg-[#f4f7f7] text-slate-600"
                  }`}
                >
                  {b.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setWomenOnly(!womenOnly)}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  womenOnly
                    ? "bg-[#0f262e] text-white"
                    : "bg-[#f4f7f7] text-slate-600"
                }`}
              >
                Women-only hours
              </button>
            </div>
          </div>

          {loadingGyms ? (
            <div className="rounded-3xl bg-white p-8 text-center text-sm text-slate-500">
              Loading verified Abeokuta listings...
            </div>
          ) : gyms.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#b9d4d1] bg-white p-6 text-center">
              <p className="text-sm font-bold text-[#0f262e]">
                No verified partner gym matches that filter yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Gym Up never fabricates listings. Clear your filters or request a gym in your area
                for our Abeokuta pilot team to verify in person.
              </p>
              <button
                type="button"
                onClick={() => {
                  setAreaFilter("");
                  setMaxBudget("");
                  setWomenOnly(false);
                }}
                className="mt-3 rounded-xl bg-[#0f8b7e] px-4 py-2 text-xs font-bold text-white"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {gyms.map((gym) => (
                <article
                  key={gym.id}
                  className="rounded-3xl border border-[#dde6e8] bg-white p-4 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#e6f6f4] px-2.5 py-0.5 text-[10px] font-bold text-[#0f8b7e]">
                          <ShieldCheck className="h-3 w-3" /> Verified{" "}
                          {formatLagosDate(gym.verifiedAt)}
                        </span>
                        {gym.beginnerInduction && (
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700">
                            Beginner Induction
                          </span>
                        )}
                        {gym.isClosed && (
                          <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-bold text-rose-700">
                            Temporarily Closed
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 text-base font-bold text-[#0f262e]">{gym.name}</h3>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-600">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#0f8b7e]" />
                        {gym.address}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        {gym.openingHours}
                      </p>
                    </div>
                  </div>

                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                    {gym.description}
                  </p>

                  {/* Equipment & Amenities */}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {gym.equipment.slice(0, 5).map((eq) => (
                      <span
                        key={eq}
                        className="rounded-lg bg-[#f4f7f7] px-2 py-1 text-[11px] font-medium text-[#0f262e]"
                      >
                        {eq}
                      </span>
                    ))}
                  </div>

                  {gym.womenOnlySessions && (
                    <p className="mt-2 text-[11px] font-medium text-[#0f8b7e]">
                      Women-only hours: {gym.womenOnlySessions}
                    </p>
                  )}

                  {/* Transparent NGN Pricing including joining fee (Blueprint p.9) */}
                  <div className="mt-3 space-y-1.5 rounded-2xl bg-[#f9fbfb] p-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Transparent NGN Plans (Africa/Lagos validity)
                    </p>
                    {gym.plans.map((plan) => (
                      <div
                        key={plan.id}
                        className="flex items-center justify-between border-b border-[#edf2f3] py-1.5 last:border-0"
                      >
                        <div>
                          <p className="text-xs font-bold text-[#0f262e]">{plan.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {plan.durationDays}d · {plan.accessRestrictions}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-extrabold text-[#0f8b7e]">
                            {formatNgn(plan.priceKobo)}
                          </p>
                          {plan.joiningFeeKobo > 0 && (
                            <p className="text-[10px] text-slate-500">
                              + {formatNgn(plan.joiningFeeKobo)} joining fee
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <p className="mt-2 text-[11px] text-slate-400">
                    Terms: {gym.cancellationTerms}
                  </p>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">
                      Manager: <strong>{gym.managerName}</strong>
                    </span>
                    <button
                      type="button"
                      disabled={gym.isClosed}
                      onClick={() => {
                        setSelectedGym(gym);
                        setSelectedPlanId(gym.plans[0]?.id || "");
                        setVisitFeedback(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f262e] px-4 py-2 text-xs font-bold text-white hover:bg-[#173a46] disabled:opacity-40"
                    >
                      <Calendar className="h-3.5 w-3.5 text-teal-300" />
                      {gym.isClosed ? "Unavailable" : "Request First Visit"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {/* CREATORS & PROGRAMS */}
      {subTab === "CREATORS" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-teal-200 bg-[#e6f6f4] p-3.5 text-xs text-[#0f262e]">
            <strong>Pilot Creator Commerce:</strong> Identity verification is displayed separately
            from checked qualifications. General programs never prescribe universal calorie targets
            or medical cures.
          </div>

          {creators.map((creator) => (
            <div
              key={creator.id}
              className="rounded-3xl border border-[#dde6e8] bg-white p-4 shadow-2xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#0f262e]">{creator.displayName}</h3>
                  <p className="text-xs text-slate-500">
                    {creator.areaOfPractice} · {creator.area}
                  </p>
                </div>
                {creator.identityVerified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#e6f6f4] px-2.5 py-0.5 text-[10px] font-bold text-[#0f8b7e]">
                    <BadgeCheck className="h-3.5 w-3.5" /> Identity Verified
                  </span>
                )}
              </div>

              <p className="mt-2 text-xs text-slate-600">{creator.bio}</p>

              <div className="mt-2.5 rounded-xl bg-[#f4f7f7] p-2.5 text-[11px] text-slate-600">
                <p>
                  <strong>Qualifications checked:</strong> {creator.qualificationsChecked}
                </p>
                <p className="mt-0.5 text-slate-500">{creator.qualificationNote}</p>
              </div>

              {/* Free Sample Tutorial */}
              <div className="mt-3 rounded-2xl border border-[#e6f0f1] bg-[#fbfdfd] p-3">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#0f8b7e]">
                  <Sparkles className="h-3.5 w-3.5" /> Free Tip: {creator.sampleTipTitle}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {creator.sampleTipBody}
                </p>
              </div>

              {/* Approved Paid Programs */}
              <div className="mt-3 space-y-2.5">
                {creator.programs.map((prog) => (
                  <div
                    key={prog.id}
                    className="rounded-2xl border border-[#dde6e8] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-[#0f262e]">{prog.title}</h4>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {prog.durationWeeks} weeks · {prog.deliveryFormat}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-xl bg-[#0f262e] px-2.5 py-1 text-xs font-extrabold text-white">
                        {formatNgn(prog.priceKobo)}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-600">{prog.summary}</p>
                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-[11px] text-slate-500">
                        Support: {prog.supportPromise}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedProgram({ creatorName: creator.displayName, program: prog });
                          setSuitabilityChecked(false);
                          setOrderMessage(null);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#0f8b7e] px-3.5 py-1.5 text-xs font-bold text-white"
                      >
                        <BookOpen className="h-3.5 w-3.5" /> Preview & Request
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* VISIT REQUEST MODAL */}
      {selectedGym && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#0f262e]/60 p-0 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
            <h3 className="text-base font-bold text-[#0f262e]">
              Request Visit — {selectedGym.name}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Live membership checkout is gated until partner & payment reconciliation checks pass.
              Book a confirmed first visit now.
            </p>

            <form onSubmit={handleVisitSubmit} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Interested Plan
                </label>
                <select
                  value={selectedPlanId}
                  onChange={(e) => setSelectedPlanId(e.target.value)}
                  className="w-full rounded-xl border border-[#dde6e8] px-3 py-2 text-sm"
                >
                  {selectedGym.plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {formatNgn(p.priceKobo)}
                      {p.joiningFeeKobo > 0 ? ` (+ ${formatNgn(p.joiningFeeKobo)} joining)` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Preferred Visit Date (Africa/Lagos)
                </label>
                <input
                  type="date"
                  required
                  value={preferredDate}
                  onChange={(e) => setPreferredDate(e.target.value)}
                  className="w-full rounded-xl border border-[#dde6e8] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Optional note for front desk
                </label>
                <input
                  type="text"
                  value={visitNote}
                  onChange={(e) => setVisitNote(e.target.value)}
                  placeholder="e.g. First time lifting, would love beginner orientation"
                  className="w-full rounded-xl border border-[#dde6e8] px-3 py-2 text-sm"
                />
              </div>

              {visitFeedback && (
                <div className="rounded-xl bg-[#e6f6f4] p-3 text-xs text-[#0f262e]">
                  {visitFeedback}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedGym(null)}
                  className="rounded-xl border border-[#dde6e8] px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submittingVisit}
                  className="rounded-xl bg-[#0f8b7e] px-4 py-2 text-xs font-bold text-white"
                >
                  {submittingVisit ? "Sending..." : "Confirm Visit Request"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATOR PROGRAM PREVIEW MODAL */}
      {selectedProgram && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#0f262e]/60 p-0 sm:items-center sm:p-4">
          <div className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
            <h3 className="text-base font-bold text-[#0f262e]">
              {selectedProgram.program.title}
            </h3>
            <p className="text-xs text-slate-500">
              By {selectedProgram.creatorName} · Version {selectedProgram.program.versionDate}
            </p>

            <div className="mt-3 space-y-2 rounded-2xl bg-[#f4f7f7] p-3 text-xs text-slate-700">
              <p>
                <strong>Best for:</strong> {selectedProgram.program.audience}
              </p>
              <p>
                <strong>Equipment:</strong> {selectedProgram.program.equipmentNeeded}
              </p>
              <p>
                <strong>Access & Support:</strong> {selectedProgram.program.accessPeriod} ·{" "}
                {selectedProgram.program.supportPromise}
              </p>
              <p>
                <strong>Refund policy:</strong> {selectedProgram.program.refundPolicy}
              </p>
            </div>

            <div className="mt-3">
              <p className="text-xs font-bold text-[#0f262e]">Sample Preview</p>
              <ul className="mt-1.5 space-y-1.5">
                {selectedProgram.program.samplePreview.map((line) => (
                  <li
                    key={line}
                    className="flex items-start gap-2 rounded-xl border border-[#eef3f4] p-2 text-xs text-slate-600"
                  >
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0f8b7e]" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            {selectedProgram.program.allergenDisclaimer && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>{selectedProgram.program.allergenDisclaimer}</span>
              </div>
            )}

            <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-xl border border-[#dde6e8] p-3 text-xs text-[#0f262e]">
              <input
                type="checkbox"
                checked={suitabilityChecked}
                onChange={(e) => setSuitabilityChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#0f8b7e]"
              />
              <span>
                I understand this is a general education program (not medical advice) and agree to
                the disclosed price ({formatNgn(selectedProgram.program.priceKobo)}) and refund
                terms.
              </span>
            </label>

            {orderMessage && (
              <div className="mt-3 rounded-xl bg-[#e6f6f4] p-3 text-xs font-medium text-[#0f262e]">
                {orderMessage}
              </div>
            )}

            <div className="mt-4 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#0f8b7e]">
                {formatNgn(selectedProgram.program.priceKobo)}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedProgram(null)}
                  className="rounded-xl border border-[#dde6e8] px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={!suitabilityChecked || submittingOrder}
                  onClick={handleProgramOrder}
                  className="rounded-xl bg-[#0f262e] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  {submittingOrder
                    ? "Submitting..."
                    : liveCheckoutEnabled
                      ? "Proceed to Checkout"
                      : "Request Pilot Order"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
