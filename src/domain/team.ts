/** Neutral social rating (middle of 1–5). */
export const DEFAULT_SOCIAL = 3;
/**
 * k: imaginary neutral ratings added to the real ones, so a team with few ratings stays near
 * neutral and a single rating cannot swing it. See PLAN.md §3.5.
 */
export const MORALE_PRIOR = 6;
export const SCORE_WEIGHT = 0.75;
export const MORALE_WEIGHT = 0.25;

/** Rating that `rater` gave `ratee` (1–5), or undefined. */
export type SocialLookup = (raterId: number, rateeId: number) => number | undefined;

/**
 * Team spirit on the 1–10 scale from the social ratings given inside the team:
 *   M = (Σ given ratings + 3·k) / (number of given ratings + k),   morale = 1 + 9·(M − 1)/4
 * Missing ratings do not count; the k neutral ratings pull a team with few ratings toward 5.5.
 */
export function moraleFrom(sumGiven: number, countGiven: number, k = MORALE_PRIOR): number {
  const m = (sumGiven + DEFAULT_SOCIAL * k) / (countGiven + k);
  return 1 + (9 * (m - 1)) / 4;
}

/**
 * Morale of a team from the ratings between its members (ordered pairs i→j, i≠j).
 * Undefined for < 2 players.
 */
export function teamMorale(memberIds: readonly number[], lookup: SocialLookup, k = MORALE_PRIOR): number | undefined {
  if (memberIds.length < 2) return undefined;
  let sum = 0;
  let given = 0;
  for (const i of memberIds)
    for (const j of memberIds)
      if (i !== j) {
        const s = lookup(i, j);
        if (s !== undefined) {
          sum += s;
          given++;
        }
      }
  return moraleFrom(sum, given, k);
}

/**
 * Team power = ¾ · Σ total scores + ¼ · n · morale (both on the 1–10 scale).
 * A team without morale (single player) counts morale as neutral (5.5).
 */
export function teamPower(totals: readonly number[], morale10: number | undefined): number {
  const n = totals.length;
  const sum = totals.reduce((s, v) => s + v, 0);
  return SCORE_WEIGHT * sum + MORALE_WEIGHT * n * (morale10 ?? 5.5);
}

/** Power scaled to 8 players, to compare teams of different size. */
export const powerPer8 = (power: number, n: number) => (n === 0 ? 0 : (power * 8) / n);
