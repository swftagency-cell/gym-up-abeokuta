// Formatting & Africa/Lagos timezone utilities per Blueprint Section 06 & 13

export function formatNgn(kobo: number): string {
  const naira = Math.round(kobo / 100);
  return `NGN ${naira.toLocaleString("en-NG")}`;
}

export function formatLagosDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function formatLagosDateTime(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

export function getLagosDayBounds(date = new Date()): { start: Date; end: Date; dateKey: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  const dateKey = `${y}-${m}-${d}`;

  // Africa/Lagos is fixed UTC+1 (no DST)
  const start = new Date(`${dateKey}T00:00:00+01:00`);
  const end = new Date(`${dateKey}T23:59:59.999+01:00`);
  return { start, end, dateKey };
}

export function getLagosWeekBounds(date = new Date()): { start: Date; end: Date; weekKey: string } {
  const { start: dayStart } = getLagosDayBounds(date);
  const lagosDate = new Date(dayStart.getTime() + 60 * 60 * 1000); // shift to inspect UTC weekday as Lagos weekday
  const dayOfWeek = lagosDate.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const mondayStart = new Date(dayStart.getTime() + diffToMonday * 24 * 60 * 60 * 1000);
  const sundayEnd = new Date(mondayStart.getTime() + 7 * 24 * 60 * 60 * 1000 - 1);
  const weekKey = mondayStart.toISOString().slice(0, 10);
  return { start: mondayStart, end: sundayEnd, weekKey };
}

export const FEATURE_FLAGS = {
  liveCheckout: process.env.FEATURE_LIVE_CHECKOUT === "true",
  aiMealScan: process.env.FEATURE_AI_MEAL_SCAN !== "false",
  rewards: process.env.FEATURE_REWARDS !== "false",
  creatorCommerce: process.env.FEATURE_CREATOR_COMMERCE !== "false",
};
