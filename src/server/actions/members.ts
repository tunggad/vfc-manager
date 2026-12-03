"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { auditLog, inviteCodes, members, MEMBER_STATUSES, ROLES } from "@/db/schema";
import { requireMember, revokeSessions } from "../auth";
import { generateInviteCode, hashInviteCode, inviteExpiry } from "../invite";

export type CodeState = { error?: string; code?: string; name?: string; expiresAt?: string };

/** Revokes older unused codes of the member and returns a fresh one (shown once). */
function issueCode(memberId: number, createdBy: number) {
  const db = getDb();
  const code = generateInviteCode();
  const expiresAt = inviteExpiry();
  db.transaction((tx) => {
    tx.update(inviteCodes)
      .set({ revokedAt: new Date() })
      .where(and(eq(inviteCodes.memberId, memberId), isNull(inviteCodes.usedAt), isNull(inviteCodes.revokedAt)))
      .run();
    tx.insert(inviteCodes).values({ memberId, codeHash: hashInviteCode(code), createdBy, expiresAt }).run();
    tx.insert(auditLog).values({ actorId: createdBy, action: "code.create", payload: { memberId } }).run();
  });
  return { code, expiresAt: expiresAt.toISOString() };
}

const addSchema = z.object({
  displayName: z.string().trim().min(2).max(40),
  role: z.enum(ROLES),
});

export async function addMember(_prev: CodeState, form: FormData): Promise<CodeState> {
  const me = await requireMember("ADMIN");
  const parsed = addSchema.safeParse({ displayName: form.get("displayName"), role: form.get("role") });
  if (!parsed.success) return { error: "nameInvalid" };

  const created = getDb()
    .insert(members)
    .values({ ...parsed.data, locale: me.locale })
    .returning({ id: members.id })
    .get();
  getDb().insert(auditLog).values({ actorId: me.id, action: "member.add", payload: { id: created.id } }).run();
  revalidatePath("/[locale]/admin/members", "page");
  return { ...issueCode(created.id, me.id), name: parsed.data.displayName };
}

export async function createAccessCode(memberId: number): Promise<CodeState> {
  const me = await requireMember("ADMIN");
  const member = getDb().select().from(members).where(eq(members.id, memberId)).get();
  if (!member || member.status === "INACTIVE") return { error: "notAllowed" };
  return { ...issueCode(member.id, me.id), name: member.displayName };
}

export async function setRole(memberId: number, role: string) {
  const me = await requireMember("ADMIN");
  const parsed = z.enum(ROLES).parse(role);
  if (memberId === me.id) return { error: "notOnSelf" };
  getDb().update(members).set({ role: parsed }).where(eq(members.id, memberId)).run();
  getDb().insert(auditLog).values({ actorId: me.id, action: "member.role", payload: { memberId, role: parsed } }).run();
  revalidatePath("/[locale]/admin/members", "page");
  return {};
}

export async function setStatus(memberId: number, status: string) {
  const me = await requireMember("ADMIN");
  const parsed = z.enum(MEMBER_STATUSES).exclude(["INVITED"]).parse(status);
  if (memberId === me.id) return { error: "notOnSelf" };
  const member = getDb().select().from(members).where(eq(members.id, memberId)).get();
  if (!member) return { error: "notAllowed" };
  // A member who never redeemed a code goes back to INVITED, not ACTIVE.
  const next = parsed === "ACTIVE" && !member.passwordHash ? "INVITED" : parsed;
  getDb().update(members).set({ status: next }).where(eq(members.id, memberId)).run();
  if (next === "INACTIVE") revokeSessions(memberId);
  getDb().insert(auditLog).values({ actorId: me.id, action: "member.status", payload: { memberId, status: next } }).run();
  revalidatePath("/[locale]/admin/members", "page");
  return {};
}
