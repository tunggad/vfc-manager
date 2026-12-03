/** Social rating used when a member has not rated a teammate. */
export const DEFAULT_SOCIAL = 3;
export const SCORE_WEIGHT = 0.75;
export const MORALE_WEIGHT = 0.25;

/** Rating that `rater` gave `ratee` (1–5), or undefined. */
export type SocialLookup = (raterId: number, rateeId: number) => number | undefined;

/**
 * Morale of a team: mean over all ordered pairs (i→j, i≠j) of the social rating,
 * missing ratings count as 3. Returned on the 1–10 scale. Undefined for < 2 players.
 */
export function teamMorale(memberIds: readonly number[], lookup: SocialLookup): number | undefined {
  if (memberIds.length < 2) return undefined;
  let sum = 0;
  let pairs = 0;
  for (const i of memberIds)
    for (const j of memberIds)
      if (i !== j) {
        sum += lookup(i, j) ?? DEFAULT_SOCIAL;
        pairs++;
      }
  const m = sum / pairs;
  return 1 + (9 * (m - 1)) / 4;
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
