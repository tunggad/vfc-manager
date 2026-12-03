import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { hash, verify } from "@node-rs/argon2";
import { and, eq, gt } from "drizzle-orm";
import { getDb } from "@/db/client";
import { members, sessions, type Member, type Role } from "@/db/schema";
import { hasRole } from "./permissions";

const COOKIE = "vfc_session";
const SESSION_DAYS = 30;

export const hashPassword = (pw: string) => hash(pw);
export const verifyPassword = (pwHash: string, pw: string) =>
  verify(pwHash, pw).catch(() => false);

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function createSession(memberId: number) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 3600 * 1000);
  getDb().insert(sessions).values({ id: sha256(token), memberId, expiresAt }).run();
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) getDb().delete(sessions).where(eq(sessions.id, sha256(token))).run();
  jar.delete(COOKIE);
}

/** Logged-in, active member or null. */
export async function getCurrentMember(): Promise<Member | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const row = getDb()
    .select({ member: members })
    .from(sessions)
    .innerJoin(members, eq(members.id, sessions.memberId))
    .where(and(eq(sessions.id, sha256(token)), gt(sessions.expiresAt, new Date())))
    .get();
  return row && row.member.status === "ACTIVE" ? row.member : null;
}

export class AuthError extends Error {}

/** For server actions: throws if not logged in or role too low. */
export async function requireMember(role: Role = "STANDARD"): Promise<Member> {
  const me = await getCurrentMember();
  if (!me || !hasRole(me.role, role)) throw new AuthError("forbidden");
  return me;
}

/** Ends all sessions of a member (deactivation, password reset). */
export function revokeSessions(memberId: number) {
  getDb().delete(sessions).where(eq(sessions.memberId, memberId)).run();
}
