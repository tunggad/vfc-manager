import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { skillRatings, socialRatings } from "@/db/schema";
import type { AttrSet } from "@/domain/positions";
import type { AttrValues } from "@/domain/scoring";
import type { SocialLookup } from "@/domain/team";
import { ratingValues } from "./players";
import { raterKey } from "./rater-key";

/** The ratings *I* gave one player (shown only to me so I can change them). */
export function getMyRatingsFor(meId: number, rateeId: number) {
  const db = getDb();
  const key = raterKey(meId);
  const skill: Partial<Record<AttrSet, AttrValues>> = {};
  for (const r of db
    .select()
    .from(skillRatings)
    .where(and(eq(skillRatings.rateeId, rateeId), eq(skillRatings.raterKey, key)))
    .all())
    skill[r.attrSet] = ratingValues(r);
  const social = db
    .select({ value: socialRatings.value })
    .from(socialRatings)
    .where(and(eq(socialRatings.rateeId, rateeId), eq(socialRatings.raterKey, key)))
    .get()?.value;
  return { skill, social };
}

/** Ids of the players I have given a skill rating / a social rating. */
export function getMyRatedIds(meId: number) {
  const db = getDb();
  const key = raterKey(meId);
  const skill = new Set(
    db.select({ id: skillRatings.rateeId }).from(skillRatings).where(eq(skillRatings.raterKey, key)).all().map((r) => r.id),
  );
  const social = new Set(
    db.select({ id: socialRatings.rateeId }).from(socialRatings).where(eq(socialRatings.raterKey, key)).all().map((r) => r.id),
  );
  return { skill, social };
}

/** Social ratings among a group of members (for team morale). Never sent to the browser. */
export function socialLookupFor(memberIds: number[]): SocialLookup {
  const keyToId = new Map(memberIds.map((id) => [raterKey(id), id]));
  const rows = memberIds.length
    ? getDb()
        .select()
        .from(socialRatings)
        .where(and(inArray(socialRatings.rateeId, memberIds), inArray(socialRatings.raterKey, [...keyToId.keys()])))
        .all()
    : [];
  const map = new Map<string, number>();
  for (const r of rows) map.set(`${keyToId.get(r.raterKey)}>${r.rateeId}`, r.value);
  return (rater, ratee) => map.get(`${rater}>${ratee}`);
}
