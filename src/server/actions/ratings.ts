"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { members, skillRatings, socialRatings } from "@/db/schema";
import { attrsOf, requiredSets, type AttrSet } from "@/domain/positions";
import { requireMember } from "../auth";
import { positionsOf } from "../players";
import { raterKey } from "../rater-key";

export type RatingState = { error?: string; saved?: boolean };

const rating = z.coerce.number().int().min(1).max(5);

/** The player being rated: active, not me, with a profile. */
async function loadRatee(rateeId: number) {
  const me = await requireMember();
  const ratee = getDb().select().from(members).where(eq(members.id, rateeId)).get();
  if (!ratee || ratee.status !== "ACTIVE" || ratee.id === me.id) return { me, ratee: null };
  return { me, ratee };
}

const refresh = (id: number) => {
  revalidatePath(`/[locale]/players/${id}`, "page");
  revalidatePath("/[locale]/players", "page");
};

/** Creates or replaces my anonymous skill rating of another player (every set their positions need). */
export async function saveSkillRating(rateeId: number, _prev: RatingState, form: FormData): Promise<RatingState> {
  const { me, ratee } = await loadRatee(rateeId);
  if (!ratee) return { error: "notAllowed" };
  const sets = requiredSets(positionsOf(ratee));
  if (sets.length === 0) return { error: "notAllowed" };

  const rows: { set: AttrSet; values: Record<string, number> }[] = [];
  for (const set of sets) {
    const values: Record<string, number> = {};
    for (const a of attrsOf(set)) {
      const v = rating.safeParse(form.get(`${set}.${a}`));
      if (!v.success) return { error: "ratingMissing" };
      values[a] = v.data;
    }
    rows.push({ set, values });
  }

  const key = raterKey(me.id);
  getDb().transaction((tx) => {
    for (const { set, values } of rows) {
      const data = { ...values, updatedAt: new Date() };
      tx.insert(skillRatings)
        .values({ rateeId, raterKey: key, attrSet: set, ...data })
        .onConflictDoUpdate({ target: [skillRatings.rateeId, skillRatings.raterKey, skillRatings.attrSet], set: data })
        .run();
    }
  });
  refresh(rateeId);
  return { saved: true };
}

export async function deleteSkillRating(rateeId: number): Promise<RatingState> {
  const me = await requireMember();
  getDb()
    .delete(skillRatings)
    .where(and(eq(skillRatings.rateeId, rateeId), eq(skillRatings.raterKey, raterKey(me.id))))
    .run();
  refresh(rateeId);
  return {};
}

/** Creates or replaces my social rating of another player. The value is never shown to others. */
export async function saveSocialRating(rateeId: number, value: number): Promise<RatingState> {
  const { me, ratee } = await loadRatee(rateeId);
  if (!ratee) return { error: "notAllowed" };
  const v = rating.safeParse(value);
  if (!v.success) return { error: "ratingMissing" };
  const data = { value: v.data, updatedAt: new Date() };
  getDb()
    .insert(socialRatings)
    .values({ rateeId, raterKey: raterKey(me.id), ...data })
    .onConflictDoUpdate({ target: [socialRatings.rateeId, socialRatings.raterKey], set: data })
    .run();
  refresh(rateeId);
  return { saved: true };
}
