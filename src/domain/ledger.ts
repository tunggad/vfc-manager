/**
 * Season points (PLAN.md §5). Closing a tournament gives every member of the winner team +2
 * and of the runner-up team +1 — with 3 teams or fewer only the winners get a point (+1).
 * Reopening adds reversal rows, so the ledger is only ever appended to.
 *
 * Leaderboard: points = Σ ledger rows. Tie-breakers: more wins → more runner-up places → more
 * tournaments played. Members still equal share a rank.
 */

export type PointsRule = { win: number; runnerUp: number };

/** Points for a tournament with `teams` teams: +2/+1 from 4 teams, otherwise only the winners +1. */
export const pointsRule = (teams: number): PointsRule => (teams >= 4 ? { win: 2, runnerUp: 1 } : { win: 1, runnerUp: 0 });

export type LedgerReason = "WIN" | "RUNNER_UP" | "REVERSAL";
export type LedgerRow = { memberId: number; tournamentId: number; points: number; reason?: LedgerReason };

export type LeaderRow = { memberId: number; points: number; wins: number; runnerUps: number; played: number; rank: number };

/** Ledger rows for closing (members only): winners and runners-up per the rule; no row for 0 points. */
export function closingRows(winners: readonly (number | null)[], runnersUp: readonly (number | null)[], rule: PointsRule = pointsRule(4)) {
  const rows: { memberId: number; points: number; reason: "WIN" | "RUNNER_UP" }[] = [];
  if (rule.win > 0) for (const id of new Set(winners)) if (id !== null) rows.push({ memberId: id, points: rule.win, reason: "WIN" });
  if (rule.runnerUp > 0) for (const id of new Set(runnersUp)) if (id !== null) rows.push({ memberId: id, points: rule.runnerUp, reason: "RUNNER_UP" });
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
 * A tournament counts as a win / runner-up place by the reason of the member's latest positive
 * row for it, as long as its rows still add up to more than 0 (not reversed).
 * @param ledger all ledger rows of the season, oldest first
 * @param played (member, tournament) pairs of closed tournaments the member played in
 */
export function leaderboard(ledger: readonly LedgerRow[], played: readonly { memberId: number; tournamentId: number }[]): LeaderRow[] {
  const net = new Map<string, number>();
  const kind = new Map<string, LedgerReason | undefined>();
  for (const r of ledger) {
    const k = `${r.memberId}:${r.tournamentId}`;
    net.set(k, (net.get(k) ?? 0) + r.points);
    if (r.points > 0) kind.set(k, r.reason);
  }
  const rows = new Map<number, LeaderRow>();
  const row = (memberId: number) => {
    if (!rows.has(memberId)) rows.set(memberId, { memberId, points: 0, wins: 0, runnerUps: 0, played: 0, rank: 0 });
    return rows.get(memberId)!;
  };
  for (const [k, p] of net) {
    const r = row(Number(k.split(":")[0]));
    r.points += p;
    if (p > 0) {
      // rows from before reasons were read: 2 = win, 1 = runner-up
      const why = kind.get(k) ?? (p >= 2 ? "WIN" : "RUNNER_UP");
      if (why === "WIN") r.wins++;
      else if (why === "RUNNER_UP") r.runnerUps++;
    }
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
