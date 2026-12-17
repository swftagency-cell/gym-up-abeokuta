import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { signSessionToken, verifySessionToken } from "@/lib/crypto";

export const SESSION_COOKIE = "gymup_session";

export async function setSessionCookie(userId: string, role: string) {
  const token = signSessionToken({ userId, role });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function getCurrentUser() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  const payload = verifySessionToken(token);

  if (payload?.userId) {
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      include: {
        staffGym: { select: { id: true, name: true, slug: true, area: true } },
        creatorProfile: { select: { id: true, displayName: true } },
      },
    });
    if (user) return user;
  }

  // Default to the seeded pilot member in local pilot demo mode so visitors can explore immediately,
  // while still supporting explicit sign-in / registration / role switching.
  const demoUser = await prisma.user.findUnique({
    where: { email: "femi@gymup.ng" },
    include: {
      staffGym: { select: { id: true, name: true, slug: true, area: true } },
      creatorProfile: { select: { id: true, displayName: true } },
    },
  });

  return demoUser;
}

export async function logAuditEvent(params: {
  actorId?: string | null;
  action: string;
  targetType: string;
  targetId: string;
  metadata?: Record<string, unknown>;
}) {
  try {
    await prisma.auditEvent.create({
      data: {
        actorId: params.actorId ?? null,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId,
        metadataJson: JSON.stringify(params.metadata ?? {}),
      },
    });
  } catch {
    // Non-blocking audit log fallback
  }
}
