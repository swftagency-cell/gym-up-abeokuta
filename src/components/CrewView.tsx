"use client";

import React, { useEffect, useState } from "react";
import {
  Users,
  Trophy,
  Gift,
  Heart,
  MessageSquare,
  Flag,
  BellOff,
  Pin,
  Send,
  ShieldAlert,
  CheckCircle2,
} from "lucide-react";
import { formatLagosDate, formatLagosDateTime, formatNgn } from "@/lib/format";

interface CrewComment {
  id: string;
  body: string;
  createdAt: string;
  author: { id: string; displayName: string; role: string };
}

interface CrewPost {
  id: string;
  type: string;
  title: string | null;
  body: string;
  encouragementCount: number;
  isPinned: boolean;
  createdAt: string;
  author: { id: string; displayName: string; role: string };
  comments: CrewComment[];
}

interface CrewRecord {
  id: string;
  name: string;
  description: string;
  type: string;
  rules: string;
  memberCount: number;
  isMember: boolean;
  myStatus: string | null;
  posts: CrewPost[];
}

interface ChallengeView {
  id: string;
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  rules: string;
  minCohortPerGym: number;
  totalEnrolled: number;
  metGoalCount: number;
  cityCompletionPct: number;
  isEnrolled: boolean;
  myWeeklyGoal: number;
  myWeeklyCount: number;
}

interface OfferRecord {
  id: string;
  merchantName: string;
  title: string;
  description: string;
  discountLabel: string;
  minSpendKobo: number;
  totalStock: number;
  remainingStock: number;
  expiresAt: string;
  terms: string;
  myClaim: { claimCode: string; status: string } | null;
}

export default function CrewView({ currentUserId }: { currentUserId: string }) {
  const [crews, setCrews] = useState<CrewRecord[]>([]);
  const [activeCrewId, setActiveCrewId] = useState<string>("");
  const [challenge, setChallenge] = useState<ChallengeView | null>(null);
  const [offers, setOffers] = useState<OfferRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [postBody, setPostBody] = useState("");
  const [postTitle, setPostTitle] = useState("");
  const [posting, setPosting] = useState(false);

  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [reportTarget, setReportTarget] = useState<{
    postId: string;
    authorId: string;
    authorName: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [reportSeverity, setReportSeverity] = useState<
    "ROUTINE" | "FINANCIAL_OR_SAFETY" | "CRITICAL"
  >("ROUTINE");
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  async function loadAll() {
    setLoading(true);
    try {
      const [crewRes, offerRes] = await Promise.all([
        fetch("/api/crews"),
        fetch("/api/offers"),
      ]);
      if (crewRes.ok) {
        const d = await crewRes.json();
        setCrews(d.crews || []);
        setChallenge(d.challenge || null);
        if (!activeCrewId && d.crews?.length > 0) {
          setActiveCrewId(d.crews[0].id);
        }
      }
      if (offerRes.ok) {
        const o = await offerRes.json();
        setOffers(o.offers || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  const activeCrew = crews.find((c) => c.id === activeCrewId) || crews[0];

  async function runCrewAction(payload: Record<string, unknown>, message?: string) {
    const res = await fetch("/api/crews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (!res.ok) {
      setStatusBanner(d.error || "Action failed.");
      return false;
    }
    if (message) setStatusBanner(message);
    await loadAll();
    return true;
  }

  async function handleJoinChallenge() {
    if (!challenge) return;
    const res = await fetch("/api/challenges/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challengeId: challenge.id }),
    });
    if (res.ok) {
      setStatusBanner("You're enrolled in the 4-Week Consistency Challenge!");
      loadAll();
    }
  }

  async function handleClaimOffer(offerId: string) {
    const res = await fetch("/api/offers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ offerId }),
    });
    const d = await res.json();
    if (!res.ok) {
      setStatusBanner(d.error || "Could not claim offer.");
      return;
    }
    setStatusBanner(`Voucher reserved! Present code ${d.claim.claimCode} at the partner desk.`);
    loadAll();
  }

  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    if (!activeCrew || !postBody.trim()) return;
    setPosting(true);
    const ok = await runCrewAction(
      {
        action: "CREATE_POST",
        crewId: activeCrew.id,
        title: postTitle.trim() || undefined,
        body: postBody.trim(),
      },
      "Posted to crew."
    );
    if (ok) {
      setPostTitle("");
      setPostBody("");
    }
    setPosting(false);
  }

  if (loading) {
    return (
      <div className="rounded-3xl bg-white p-8 text-center text-sm text-slate-500">
        Loading Abeokuta crews & challenge...
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-6">
      {statusBanner && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-teal-200 bg-[#e6f6f4] px-4 py-3 text-xs font-medium text-[#0f262e]">
          <span>{statusBanner}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-slate-500 underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4-WEEK CONSISTENCY CHALLENGE CARD (Blueprint p.13) */}
      {challenge && (
        <section className="rounded-3xl bg-[#0f262e] p-4 text-white">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#0f8b7e]">
                <Trophy className="h-5 w-5" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-teal-300">
                  Pilot Consistency Challenge · Ends {formatLagosDate(challenge.endDate)}
                </span>
                <h2 className="text-base font-bold leading-snug">{challenge.title}</h2>
              </div>
            </div>
            {challenge.isEnrolled ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-teal-500/20 px-2.5 py-1 text-[11px] font-bold text-teal-200">
                <CheckCircle2 className="h-3.5 w-3.5" /> Enrolled
              </span>
            ) : (
              <button
                type="button"
                onClick={handleJoinChallenge}
                className="shrink-0 rounded-xl bg-[#0f8b7e] px-3 py-1.5 text-xs font-bold text-white"
              >
                Join Free
              </button>
            )}
          </div>

          <p className="mt-2 text-xs text-slate-300">{challenge.description}</p>

          <div className="mt-3 grid grid-cols-3 gap-2 rounded-2xl bg-white/10 p-3 text-center">
            <div>
              <span className="block text-[10px] text-teal-200">Your Week</span>
              <strong className="text-sm">
                {Math.min(challenge.myWeeklyCount, challenge.myWeeklyGoal)} /{" "}
                {challenge.myWeeklyGoal}
              </strong>
            </div>
            <div>
              <span className="block text-[10px] text-teal-200">City Goal Rate</span>
              <strong className="text-sm">{challenge.cityCompletionPct}%</strong>
            </div>
            <div>
              <span className="block text-[10px] text-teal-200">Enrolled</span>
              <strong className="text-sm">{challenge.totalEnrolled}</strong>
            </div>
          </div>

          <p className="mt-2 text-[10px] text-slate-400">
            Fairness rule: {challenge.rules}
          </p>
        </section>
      )}

      {/* MERCHANT-FUNDED OFFERS (Explicitly separated from non-cash XP per Blueprint p.14) */}
      {offers.length > 0 && (
        <section className="space-y-2 rounded-3xl border border-[#dde6e8] bg-white p-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#0f262e]">
              <Gift className="h-4 w-4 text-[#0f8b7e]" />
              Merchant-Funded Partner Offers
            </h3>
            <span className="text-[10px] font-semibold text-slate-400">
              Capped stock · Separate from XP
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {offers.map((offer) => (
              <div
                key={offer.id}
                className="flex flex-col justify-between rounded-2xl border border-[#e6eff0] bg-[#f9fbfb] p-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[#e6f6f4] px-2 py-0.5 text-[10px] font-extrabold text-[#0f8b7e]">
                      {offer.discountLabel}
                    </span>
                    <span className="text-[10px] font-medium text-slate-500">
                      {offer.remainingStock} / {offer.totalStock} left
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-bold text-[#0f262e]">{offer.title}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">{offer.merchantName}</p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Min spend {formatNgn(offer.minSpendKobo)} · Expires{" "}
                    {formatLagosDate(offer.expiresAt)}
                  </p>
                </div>
                <div className="mt-2.5">
                  {offer.myClaim ? (
                    <div className="rounded-xl bg-[#0f262e] px-3 py-1.5 text-center text-xs font-bold text-teal-200">
                      Voucher: {offer.myClaim.claimCode}
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={offer.remainingStock <= 0}
                      onClick={() => handleClaimOffer(offer.id)}
                      className="w-full rounded-xl bg-[#0f8b7e] py-1.5 text-xs font-bold text-white disabled:opacity-40"
                    >
                      {offer.remainingStock > 0 ? "Claim Voucher" : "Out of Stock"}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* CREW SELECTOR */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {crews.map((crew) => (
          <button
            key={crew.id}
            type="button"
            onClick={() => setActiveCrewId(crew.id)}
            className={`flex shrink-0 items-center gap-1.5 rounded-2xl border px-3.5 py-2 text-xs font-bold transition ${
              activeCrew?.id === crew.id
                ? "border-[#0f262e] bg-[#0f262e] text-white"
                : "border-[#dde6e8] bg-white text-[#0f262e]"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            {crew.name}
          </button>
        ))}
      </div>

      {/* ACTIVE CREW SPACE */}
      {activeCrew && (
        <section className="space-y-3">
          <div className="rounded-3xl border border-[#dde6e8] bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#0f262e]">{activeCrew.name}</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {activeCrew.type === "GYM_CREW" ? "Official Gym Crew" : "Friend Crew"} ·{" "}
                  {activeCrew.memberCount} members
                </p>
              </div>
              <div className="flex gap-1.5">
                {activeCrew.isMember ? (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        runCrewAction(
                          { action: "TOGGLE_MUTE", crewId: activeCrew.id },
                          activeCrew.myStatus === "MUTED" ? "Crew unmuted." : "Crew muted."
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-[#dde6e8] px-2.5 py-1.5 text-[11px] font-semibold text-slate-600"
                    >
                      <BellOff className="h-3.5 w-3.5" />
                      {activeCrew.myStatus === "MUTED" ? "Unmute" : "Mute"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runCrewAction(
                          { action: "LEAVE", crewId: activeCrew.id },
                          "Left crew."
                        )
                      }
                      className="rounded-xl border border-[#dde6e8] px-2.5 py-1.5 text-[11px] font-semibold text-slate-600"
                    >
                      Leave
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      runCrewAction(
                        { action: "JOIN", crewId: activeCrew.id },
                        `Joined ${activeCrew.name}!`
                      )
                    }
                    className="rounded-xl bg-[#0f8b7e] px-3.5 py-1.5 text-xs font-bold text-white"
                  >
                    Join Crew
                  </button>
                )}
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-600">{activeCrew.description}</p>
            <p className="mt-2 rounded-xl bg-[#f4f7f7] p-2.5 text-[11px] text-slate-600">
              <strong>Crew Rules:</strong> {activeCrew.rules}
            </p>
          </div>

          {/* Post Composer */}
          {activeCrew.isMember && (
            <form
              onSubmit={handleCreatePost}
              className="space-y-2 rounded-3xl border border-[#dde6e8] bg-white p-4"
            >
              <input
                type="text"
                value={postTitle}
                onChange={(e) => setPostTitle(e.target.value)}
                placeholder="Optional topic / question title"
                className="w-full rounded-xl border border-[#dde6e8] bg-[#f9fbfb] px-3 py-2 text-xs outline-none focus:border-[#0f8b7e] focus:bg-white"
              />
              <textarea
                rows={2}
                required
                value={postBody}
                onChange={(e) => setPostBody(e.target.value)}
                placeholder="Ask a training question, share a win, or encourage your crew..."
                className="w-full rounded-xl border border-[#dde6e8] bg-[#f9fbfb] px-3 py-2 text-sm outline-none focus:border-[#0f8b7e] focus:bg-white"
              />
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400">
                  Chronological crew feed · No unsolicited body shaming
                </span>
                <button
                  type="submit"
                  disabled={posting || !postBody.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0f262e] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" /> Post
                </button>
              </div>
            </form>
          )}

          {/* Posts Feed */}
          <div className="space-y-3">
            {activeCrew.posts.map((post) => (
              <article
                key={post.id}
                className="rounded-3xl border border-[#dde6e8] bg-white p-4 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {post.isPinned && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                          <Pin className="h-3 w-3" /> Pinned
                        </span>
                      )}
                      <span className="rounded-full bg-[#e6f6f4] px-2 py-0.5 text-[10px] font-bold text-[#0f8b7e]">
                        {post.type}
                      </span>
                      <span className="text-xs font-bold text-[#0f262e]">
                        {post.author.displayName}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      {formatLagosDateTime(post.createdAt)}
                    </p>
                  </div>
                  {post.author.id !== currentUserId && (
                    <button
                      type="button"
                      onClick={() =>
                        setReportTarget({
                          postId: post.id,
                          authorId: post.author.id,
                          authorName: post.author.displayName,
                        })
                      }
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
                      title="Report or block"
                    >
                      <Flag className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {post.title && (
                  <h4 className="mt-2 text-sm font-bold text-[#0f262e]">{post.title}</h4>
                )}
                <p className="mt-1 text-xs leading-relaxed text-slate-700">{post.body}</p>

                <div className="mt-3 flex items-center gap-4 border-t border-[#f0f4f5] pt-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      runCrewAction({ action: "ENCOURAGE", postId: post.id })
                    }
                    className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-[#0f8b7e]"
                  >
                    <Heart className="h-4 w-4 text-[#0f8b7e]" />
                    Encourage ({post.encouragementCount})
                  </button>
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <MessageSquare className="h-4 w-4" />
                    {post.comments.length} replies
                  </span>
                </div>

                {/* Comments */}
                {post.comments.length > 0 && (
                  <div className="mt-2.5 space-y-1.5 border-l-2 border-[#e6f6f4] pl-3">
                    {post.comments.map((c) => (
                      <div key={c.id} className="rounded-xl bg-[#f9fbfb] p-2 text-xs">
                        <span className="font-bold text-[#0f262e]">{c.author.displayName}: </span>
                        <span className="text-slate-700">{c.body}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-2.5 flex gap-2">
                  <input
                    type="text"
                    value={commentDrafts[post.id] || ""}
                    onChange={(e) =>
                      setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                    }
                    placeholder="Write an encouraging reply..."
                    className="flex-1 rounded-xl border border-[#dde6e8] bg-[#f9fbfb] px-3 py-1.5 text-xs outline-none focus:border-[#0f8b7e] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const text = (commentDrafts[post.id] || "").trim();
                      if (!text) return;
                      const ok = await runCrewAction({
                        action: "CREATE_COMMENT",
                        postId: post.id,
                        body: text,
                      });
                      if (ok) setCommentDrafts((prev) => ({ ...prev, [post.id]: "" }));
                    }}
                    className="rounded-xl bg-[#e6f6f4] px-3 py-1.5 text-xs font-bold text-[#0f8b7e]"
                  >
                    Reply
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* REPORT / BLOCK MODAL (Blueprint M07 & Section 17) */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#0f262e]/60 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#0f262e]">
              <ShieldAlert className="h-5 w-5 text-rose-600" />
              Safety & Moderation Controls
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Report content to the Gym Up moderation queue, or block {reportTarget.authorName}{" "}
              immediately so you no longer see their posts.
            </p>

            <div className="mt-3 space-y-2.5">
              <select
                value={reportSeverity}
                onChange={(e) =>
                  setReportSeverity(
                    e.target.value as "ROUTINE" | "FINANCIAL_OR_SAFETY" | "CRITICAL"
                  )
                }
                className="w-full rounded-xl border border-[#dde6e8] px-3 py-2 text-xs"
              >
                <option value="ROUTINE">Routine report (spam, off-topic, rude)</option>
                <option value="FINANCIAL_OR_SAFETY">
                  Unsafe advice / fraud / body-shaming claim
                </option>
                <option value="CRITICAL">
                  Critical threat / sensitive data exposure (hides immediately)
                </option>
              </select>

              <textarea
                rows={3}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Briefly describe what happened..."
                className="w-full rounded-xl border border-[#dde6e8] px-3 py-2 text-xs"
              />
            </div>

            <div className="mt-4 flex flex-wrap justify-between gap-2">
              <button
                type="button"
                onClick={async () => {
                  await runCrewAction(
                    { action: "BLOCK_USER", blockedUserId: reportTarget.authorId },
                    `Blocked ${reportTarget.authorName}. Their posts are hidden from your feed.`
                  );
                  setReportTarget(null);
                }}
                className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700"
              >
                Block User
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  className="rounded-xl border border-[#dde6e8] px-3 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={reportReason.trim().length < 3}
                  onClick={async () => {
                    await runCrewAction(
                      {
                        action: "REPORT",
                        targetType: "POST",
                        targetId: reportTarget.postId,
                        reason: reportReason,
                        severity: reportSeverity,
                      },
                      "Report sent to the Gym Up moderation queue."
                    );
                    setReportReason("");
                    setReportTarget(null);
                  }}
                  className="rounded-xl bg-[#0f262e] px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
                >
                  Submit Report
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
