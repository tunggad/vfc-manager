import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { members, SELF_KEY, skillRatings, type Member, type SkillRating } from "@/db/schema";
import { attrsOf, requiredSets, type AttrSet, type Position } from "@/domain/positions";
import { VFC_KITS, type Jersey } from "@/domain/jersey";
import { mediaUrl } from "./media";
import { effectiveValues, playerScores, type AttrValues, type PositionScore, type SetRatings } from "@/domain/scoring";

export type PlayerView = {
  id: number;
  displayName: string;
  shirtNumber: number | null;
  heightCm: number | null;
  weightKg: number | null;
  role: Member["role"];
  positions: Position[];
  scores: PositionScore[];
  /** Combined (self + peers) value per attribute, for each set the positions need. */
  attributes: Partial<Record<AttrSet, AttrValues>>;
  /** Number of other members who rated each set. */
  peerCounts: Partial<Record<AttrSet, number>>;
  /** Face photo and AI card portrait (M8), as URLs for signed-in members. */
  avatarUrl: string | null;
  artUrl: string | null;
  /** Jersey on the card: the loved team's or the VFC kit. */
  jersey: Jersey;
};

export const positionsOf = (m: Pick<Member, "position1" | "position2">): Position[] =>
  [m.position1, m.position2].filter((p): p is Position => !!p);

export function ratingValues(r: SkillRating): AttrValues {
  const out: AttrValues = {};
  for (const a of attrsOf(r.attrSet)) {
    const v = r[a];
    if (v !== null && v !== undefined) out[a] = v;
  }
  return out;
}

function groupRatings(rows: SkillRating[]) {
  const byMember = new Map<number, Partial<Record<AttrSet, SetRatings>>>();
  for (const r of rows) {
    const sets = byMember.get(r.rateeId) ?? {};
    const set = (sets[r.attrSet] ??= { peers: [] });
    if (r.raterKey === SELF_KEY) set.self = ratingValues(r);
    else set.peers.push(ratingValues(r));
    byMember.set(r.rateeId, sets);
  }
  return byMember;
}

function toView(m: Member, ratings: Partial<Record<AttrSet, SetRatings>> = {}): PlayerView {
  const positions = positionsOf(m);
  return {
    id: m.id,
    displayName: m.displayName,
    shirtNumber: m.shirtNumber,
    heightCm: m.heightCm,
    weightKg: m.weightKg,
    role: m.role,
    positions,
    scores: playerScores(positions, ratings),
    attributes: Object.fromEntries(
      requiredSets(positions).map((s) => [s, effectiveValues(s, ratings[s]?.self, ratings[s]?.peers ?? [])]),
    ),
    peerCounts: Object.fromEntries(requiredSets(positions).map((s) => [s, ratings[s]?.peers.length ?? 0])),
    avatarUrl: mediaUrl(m.avatarFile),
    artUrl: m.avatarFile ? mediaUrl(m.cardArtFile) : null,
    jersey: m.jersey ?? { ...VFC_KITS[m.vfcKit] },
  };
}

/**
 * What visitors who are not signed in may see: name, number, positions, scores and the drawn card,
 * but no height, weight, face photo or AI portrait (the portrait shows the face).
 */
export function publicPlayer(p: PlayerView): PlayerView {
  return { ...p, heightCm: null, weightKg: null, avatarUrl: null, artUrl: null };
}

export function getPlayer(memberId: number): PlayerView | null {
  const db = getDb();
  const m = db.select().from(members).where(eq(members.id, memberId)).get();
  if (!m) return null;
  const rows = db.select().from(skillRatings).where(eq(skillRatings.rateeId, memberId)).all();
  return toView(m, groupRatings(rows).get(memberId));
}

/** All active members, with scores. */
export function listPlayers(): PlayerView[] {
  const db = getDb();
  const list = db.select().from(members).where(eq(members.status, "ACTIVE")).orderBy(asc(members.displayName)).all();
  if (list.length === 0) return [];
  const rows = db.select().from(skillRatings).where(inArray(skillRatings.rateeId, list.map((m) => m.id))).all();
  const grouped = groupRatings(rows);
  return list.map((m) => toView(m, grouped.get(m.id)));
}

export function getSelfRatings(memberId: number): Partial<Record<AttrSet, AttrValues>> {
  const rows = getDb().select().from(skillRatings).where(eq(skillRatings.rateeId, memberId)).all();
  const out: Partial<Record<AttrSet, AttrValues>> = {};
  for (const r of rows) if (r.raterKey === SELF_KEY) out[r.attrSet] = ratingValues(r);
  return out;
}

/** Players by id (any status), with scores. */
export function getPlayersByIds(ids: number[]): Map<number, PlayerView> {
  if (ids.length === 0) return new Map();
  const db = getDb();
  const list = db.select().from(members).where(inArray(members.id, ids)).all();
  const grouped = groupRatings(db.select().from(skillRatings).where(inArray(skillRatings.rateeId, ids)).all());
  return new Map(list.map((m) => [m.id, toView(m, grouped.get(m.id))]));
}
