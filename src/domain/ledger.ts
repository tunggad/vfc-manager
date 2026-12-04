/**
 * Season points (PLAN.md §5). Closing a tournament gives every member of the winner team +2
 * and of the runner-up team +1. Reopening adds reversal rows (−2 / −1), so the ledger is only
 * ever appended to.
 *
 * Leaderboard: points = Σ ledger rows. Tie-breakers: more wins → more runner-up places → more
 * tournaments played. Members still equal share a rank.
 */

export const WIN_POINTS = 2;
export const RUNNER_UP_POINTS = 1;

export type LedgerRow = { memberId: number; tournamentId: number; points: number };

export type LeaderRow = { memberId: number; points: number; wins: number; runnerUps: number; played: number; rank: number };

/** Ledger rows for closing: +2 for the winners, +1 for the runners-up (members only). */
export function closingRows(winners: readonly (number | null)[], runnersUp: readonly (number | null)[]) {
  const rows: { memberId: number; points: number; reason: "WIN" | "RUNNER_UP" }[] = [];
  for (const id of new Set(winners)) if (id !== null) rows.push({ memberId: id, points: WIN_POINTS, reason: "WIN" });
  for (const id of new Set(runnersUp)) if (id !== null) rows.push({ memberId: id, points: RUNNER_UP_POINTS, reason: "RUNNER_UP" });
  return rows;
}

/** Rows that cancel what a tournament currently gives each member. */
export function reversalRows(ledger: readonly LedgerRow[], tournamentId: number) {
  const net = new Map<number, number>();
  for (const r of ledger) if (r.tournamentId === tournamentId) net.set(r.memberId, (net.get(r.memberId) ?? 0) + r.points);
  return [...net].filter(([, p]) => p !== 0).map(([memberId, p]) => ({ memberId, points: -p, reason: "REVERSAL" as const }));
}

/**
 * Leaderboard of one season.
 * @param ledger all ledger rows of the season
 * @param played (member, tournament) pairs of closed tournaments the member played in
 */
export function leaderboard(ledger: readonly LedgerRow[], played: readonly { memberId: number; tournamentId: number }[]): LeaderRow[] {
  const net = new Map<string, number>();
  for (const r of ledger) {
    const k = `${r.memberId}:${r.tournamentId}`;
    net.set(k, (net.get(k) ?? 0) + r.points);
  }
  const rows = new Map<number, LeaderRow>();
  const row = (memberId: number) => {
    if (!rows.has(memberId)) rows.set(memberId, { memberId, points: 0, wins: 0, runnerUps: 0, played: 0, rank: 0 });
    return rows.get(memberId)!;
  };
  for (const [k, p] of net) {
    const r = row(Number(k.split(":")[0]));
    r.points += p;
    if (p === WIN_POINTS) r.wins++;
    else if (p === RUNNER_UP_POINTS) r.runnerUps++;
  }
  const seen = new Set<string>();
  for (const p of played) {
    const k = `${p.memberId}:${p.tournamentId}`;
    if (seen.has(k)) continue;
    seen.add(k);
    row(p.memberId).played++;
  }
  const list = [...rows.values()].sort(
    (a, b) => b.points - a.points || b.wins - a.wins || b.runnerUps - a.runnerUps || b.played - a.played || a.memberId - b.memberId,
  );
  const same = (a: LeaderRow, b: LeaderRow) =>
    a.points === b.points && a.wins === b.wins && a.runnerUps === b.runnerUps && a.played === b.played;
  list.forEach((r, i) => (r.rank = i > 0 && same(list[i - 1], r) ? list[i - 1].rank : i + 1));
  return list;
}
