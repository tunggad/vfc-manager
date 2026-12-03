"use server";

import { and, eq } from "drizzle-orm";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { members, SELF_KEY, skillRatings } from "@/db/schema";
import { redirect } from "@/i18n/navigation";
import { attrsOf, POSITIONS, requiredSets, type AttrSet, type Position } from "@/domain/positions";
import { requireMember } from "../auth";
import { positionsOf } from "../players";

export type ProfileState = { error?: string; saved?: boolean };

const optionalInt = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v === null ? undefined : v), z.coerce.number().int().min(min).max(max).optional());

const profileSchema = z
  .object({
    displayName: z.string().trim().min(2).max(40),
    shirtNumber: optionalInt(1, 99),
    heightCm: optionalInt(120, 230),
    weightKg: optionalInt(35, 180),
    position1: z.enum(POSITIONS),
    position2: z.preprocess((v) => (v === "" ? undefined : v), z.enum(POSITIONS).optional()),
  })
  .refine((d) => d.position1 !== d.position2, { message: "samePosition", path: ["position2"] });

export async function saveProfile(_prev: ProfileState, form: FormData): Promise<ProfileState> {
  const me = await requireMember();
  const parsed = profileSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = String(issue.path[0] ?? "");
    const key = issue.message === "samePosition" ? "samePosition" : `invalid_${field}`;
    return { error: key };
  }
  const d = parsed.data;
  getDb()
    .update(members)
    .set({
      displayName: d.displayName,
      shirtNumber: d.shirtNumber ?? null,
      heightCm: d.heightCm ?? null,
      weightKg: d.weightKg ?? null,
      position1: d.position1,
      position2: d.position2 ?? null,
    })
    .where(eq(members.id, me.id))
    .run();

  // A new attribute set (e.g. GK just added) still needs a self-evaluation.
  const missing = selfEvalMissing(me.id, positionsOf({ position1: d.position1, position2: d.position2 ?? null }));
  redirect({ href: missing ? "/me/evaluation" : "/", locale: await getLocale() });
  return { saved: true };
}

function selfEvalMissing(memberId: number, positions: Position[]): boolean {
  const have = getDb()
    .select({ set: skillRatings.attrSet })
    .from(skillRatings)
    .where(and(eq(skillRatings.rateeId, memberId), eq(skillRatings.raterKey, SELF_KEY)))
    .all()
    .map((r) => r.set);
  return requiredSets(positions).some((s) => !have.includes(s));
}

const rating = z.coerce.number().int().min(1).max(5);

/** Saves the self-evaluation for every attribute set the member's positions need. */
export async function saveSelfEvaluation(_prev: ProfileState, form: FormData): Promise<ProfileState> {
  const me = await requireMember();
  const sets = requiredSets(positionsOf(me));
  if (sets.length === 0) return { error: "noPositions" };

  const values: Partial<Record<AttrSet, Record<string, number>>> = {};
  for (const set of sets) {
    values[set] = {};
    for (const a of attrsOf(set)) {
      const v = rating.safeParse(form.get(`${set}.${a}`));
      if (!v.success) return { error: "ratingMissing" };
      values[set]![a] = v.data;
    }
  }

  const db = getDb();
  db.transaction((tx) => {
    for (const set of sets) {
      const row = { ...values[set], updatedAt: new Date() } as Record<string, number | Date>;
      tx.insert(skillRatings)
        .values({ rateeId: me.id, raterKey: SELF_KEY, attrSet: set, ...row } as typeof skillRatings.$inferInsert)
        .onConflictDoUpdate({ target: [skillRatings.rateeId, skillRatings.raterKey, skillRatings.attrSet], set: row })
        .run();
    }
  });
  redirect({ href: "/", locale: await getLocale() });
  return { saved: true };
}
