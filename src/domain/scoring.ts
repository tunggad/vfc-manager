import { attrSetFor, attrsOf, type Attr, type AttrSet, type Position } from "./positions";

/** Values 1–5 for the attributes of one set. Missing GK-only attributes are allowed for FIELD. */
export type AttrValues = Partial<Record<Attr, number>>;

export type Weights = Record<Position, Partial<Record<Attr, number>>>;

/** Default weights per position (PLAN.md §3.3). Each position sums to 1. */
export const DEFAULT_WEIGHTS: Weights = {
  CB:   { skill: 0.10, speed: 0.15, physical: 0.20, stamina: 0.10, defAware: 0.35, offAware: 0.10 },
  WING: { skill: 0.20, speed: 0.25, physical: 0.10, stamina: 0.20, defAware: 0.05, offAware: 0.20 },
  DMF:  { skill: 0.15, speed: 0.10, physical: 0.20, stamina: 0.20, defAware: 0.25, offAware: 0.10 },
  AMF:  { skill: 0.25, speed: 0.15, physical: 0.10, stamina: 0.15, defAware: 0.05, offAware: 0.30 },
  ST:   { skill: 0.20, speed: 0.20, physical: 0.15, stamina: 0.10, defAware: 0.05, offAware: 0.30 },
  GK:   { gkSkill: 0.50, defMgmt: 0.20, footSkill: 0.10, physical: 0.05, speed: 0.05, skill: 0.05, defAware: 0.05 },
};

export const SELF_WEIGHT = 2;
export const TRIM_FROM = 5;
export const PROVISIONAL_BELOW = 3;

/**
 * Effective value of one attribute:
 *   (W_self · self + Σ peers) / (W_self + n)
 * With 5+ peer ratings the single highest and lowest are dropped first.
 */
export function effectiveValue(self: number | undefined, peers: number[], selfWeight = SELF_WEIGHT): number | undefined {
  let p = peers;
  if (p.length >= TRIM_FROM) p = [...p].sort((a, b) => a - b).slice(1, -1);
  const w = self === undefined ? 0 : selfWeight;
  const total = w * (self ?? 0) + p.reduce((s, v) => s + v, 0);
  const n = w + p.length;
  return n === 0 ? undefined : total / n;
}

/** Combines self and peer ratings of one attribute set into effective values. */
export function effectiveValues(set: AttrSet, self: AttrValues | undefined, peers: AttrValues[]): AttrValues {
  const out: AttrValues = {};
  for (const a of attrsOf(set)) {
    const v = effectiveValue(
      self?.[a],
      peers.map((r) => r[a]).filter((x): x is number => x !== undefined),
    );
    if (v !== undefined) out[a] = v;
  }
  return out;
}

/** 1–5 average → 1.0–10.0, rounded to one decimal. Undefined if any weighted attribute is missing. */
export function totalScore(values: AttrValues, position: Position, weights: Weights = DEFAULT_WEIGHTS): number | undefined {
  let avg = 0;
  for (const [attr, w] of Object.entries(weights[position]) as [Attr, number][]) {
    const v = values[attr];
    if (v === undefined) return undefined;
    avg += w * v;
  }
  return Math.round((1 + (9 * (avg - 1)) / 4) * 10) / 10;
}

export type SetRatings = { self?: AttrValues; peers: AttrValues[] };
export type PositionScore = { position: Position; total: number | undefined; provisional: boolean; peerCount: number };

/** Score for each of the player's positions, using the matching attribute set. */
export function playerScores(
  positions: readonly Position[],
  ratings: Partial<Record<AttrSet, SetRatings>>,
  weights: Weights = DEFAULT_WEIGHTS,
): PositionScore[] {
  return positions.map((position) => {
    const set = attrSetFor(position);
    const r = ratings[set] ?? { peers: [] };
    return {
      position,
      total: totalScore(effectiveValues(set, r.self, r.peers), position, weights),
      provisional: r.peers.length < PROVISIONAL_BELOW,
      peerCount: r.peers.length,
    };
  });
}

export type Tier = "none" | "bronze" | "silver" | "gold" | "legend";

export function tierOf(total: number | undefined): Tier {
  if (total === undefined) return "none";
  if (total >= 8.5) return "legend";
  if (total >= 7) return "gold";
  if (total >= 5) return "silver";
  return "bronze";
}
