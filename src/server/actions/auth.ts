"use server";

import { and, eq, gt, isNull } from "drizzle-orm";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { auditLog, inviteCodes, members } from "@/db/schema";
import { redirect } from "@/i18n/navigation";
import {
  createSession,
  destroySession,
  hashPassword,
  revokeSessions,
  verifyPassword,
} from "../auth";
import { hashInviteCode } from "../invite";
import { clearAttempts, tooManyAttempts } from "../rate-limit";

/** `error` is a message key under "errors" in the i18n files. */
export type FormState = { error?: string };

const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,24}$/);

export async function login(_prev: FormState, form: FormData): Promise<FormState> {
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (tooManyAttempts(`login:${username}`)) return { error: "tooManyAttempts" };

  const member = getDb().select().from(members).where(eq(members.username, username)).get();
  const ok =
    member?.passwordHash &&
    member.status === "ACTIVE" &&
    (await verifyPassword(member.passwordHash, password));
  if (!ok || !member) return { error: "invalidLogin" };

  clearAttempts(`login:${username}`);
  await createSession(member.id);
  redirect({ href: "/", locale: member.locale });
  return {};
}

export async function logout() {
  await destroySession();
  redirect({ href: "/login", locale: await getLocale() });
}

/**
 * Redeems an access code. For a new member it sets username + password;
 * for an existing member it resets the password (username stays).
 */
export async function redeemInvite(_prev: FormState, form: FormData): Promise<FormState> {
  const code = String(form.get("code") ?? "");
  const password = String(form.get("password") ?? "");
  if (tooManyAttempts(`invite:${code}`)) return { error: "tooManyAttempts" };
  if (password.length < 8) return { error: "passwordTooShort" };
  if (password !== form.get("passwordConfirm")) return { error: "passwordMismatch" };

  const db = getDb();
  const invite = db
    .select({ invite: inviteCodes, member: members })
    .from(inviteCodes)
    .innerJoin(members, eq(members.id, inviteCodes.memberId))
    .where(
      and(
        eq(inviteCodes.codeHash, hashInviteCode(code)),
        isNull(inviteCodes.usedAt),
        isNull(inviteCodes.revokedAt),
        gt(inviteCodes.expiresAt, new Date()),
      ),
    )
    .get();
  if (!invite || invite.member.status === "INACTIVE") return { error: "invalidCode" };

  const isNew = invite.member.status === "INVITED";
  let username = invite.member.username;
  if (isNew) {
    const parsed = usernameSchema.safeParse(form.get("username"));
    if (!parsed.success) return { error: "usernameInvalid" };
    username = parsed.data;
    const taken = db.select({ id: members.id }).from(members).where(eq(members.username, username)).get();
    if (taken && taken.id !== invite.member.id) return { error: "usernameTaken" };
  }

  const passwordHash = await hashPassword(password);
  db.transaction((tx) => {
    tx.update(members)
      .set({ username, passwordHash, status: "ACTIVE" })
      .where(eq(members.id, invite.member.id))
      .run();
    tx.update(inviteCodes).set({ usedAt: new Date() }).where(eq(inviteCodes.id, invite.invite.id)).run();
    tx.insert(auditLog)
      .values({ actorId: invite.member.id, action: isNew ? "invite.redeem" : "password.reset" })
      .run();
  });
  revokeSessions(invite.member.id);
  clearAttempts(`invite:${code}`);
  await createSession(invite.member.id);
  redirect({ href: "/", locale: await getLocale() });
  return {};
}
