/**
 * Standings of one tournament (PLAN.md §5).
 * Win 3 / draw 1 / loss 0. Order: points → goal difference → goals scored → head-to-head
 * (points, then goal difference, then goals among the tied teams). Teams still equal share a rank.
 */

export type PointsRules = { win: number; draw: number };
export const DEFAULT_POINTS: PointsRules = { win: 3, draw: 1 };

export type MatchResult = { home: number; away: number; homeGoals: number | null; awayGoals: number | null };

export type StandingRow = {
  team: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  /** 1-based; equal for teams that cannot be separated. */
  rank: number;
};

type Goals = Pick<MatchResult, "homeGoals" | "awayGoals">;
const played = (m: Goals) => m.homeGoals !== null && m.awayGoals !== null;

function table(teams: readonly number[], matches: readonly MatchResult[], rules: PointsRules) {
  const rows = new Map<number, StandingRow>(
    teams.map((team) => [team, { team, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, goalDiff: 0, points: 0, rank: 0 }]),
  );
  for (const m of matches) {
    const h = rows.get(m.home);
    const a = rows.get(m.away);
    if (!h || !a || !played(m)) continue;
    const hg = m.homeGoals!;
    const ag = m.awayGoals!;
    h.played++;
    a.played++;
    h.goalsFor += hg;
    h.goalsAgainst += ag;
    a.goalsFor += ag;
    a.goalsAgainst += hg;
    if (hg > ag) {
      h.won++;
      a.lost++;
      h.points += rules.win;
    } else if (hg < ag) {
      a.won++;
      h.lost++;
      a.points += rules.win;
    } else {
      h.drawn++;
      a.drawn++;
      h.points += rules.draw;
      a.points += rules.draw;
    }
  }
  for (const r of rows.values()) r.goalDiff = r.goalsFor - r.goalsAgainst;
  return rows;
}

const key = (r: StandingRow) => [r.points, r.goalDiff, r.goalsFor];
const cmp = (a: number[], b: number[]) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return b[i] - a[i];
  return 0;
};

export function standings(teams: readonly number[], matches: readonly MatchResult[], rules: PointsRules = DEFAULT_POINTS): StandingRow[] {
  const rows = [...table(teams, matches, rules).values()];
  // groups equal on points, goal difference and goals
  rows.sort((a, b) => cmp(key(a), key(b)) || a.team - b.team);
  const sortKey = new Map<number, number[]>();
  let i = 0;
  while (i < rows.length) {
    let j = i + 1;
    while (j < rows.length && cmp(key(rows[i]), key(rows[j])) === 0) j++;
    const group = rows.slice(i, j);
    if (group.length > 1) {
      const ids = group.map((r) => r.team);
      const mini = table(ids, matches.filter((m) => ids.includes(m.home) && ids.includes(m.away)), rules);
      for (const r of group) sortKey.set(r.team, [...key(r), ...key(mini.get(r.team)!)]);
    } else sortKey.set(group[0].team, [...key(group[0]), 0, 0, 0]);
    i = j;
  }
  rows.sort((a, b) => cmp(sortKey.get(a.team)!, sortKey.get(b.team)!) || a.team - b.team);
  rows.forEach((r, idx) => {
    const prev = rows[idx - 1];
    r.rank = prev && cmp(sortKey.get(prev.team)!, sortKey.get(r.team)!) === 0 ? prev.rank : idx + 1;
  });
  return rows;
}

export const allPlayed = (matches: readonly Goals[]) => matches.length > 0 && matches.every(played);

/**
 * Who may be 1st and 2nd. When teams on those places cannot be separated by the rules, the
 * admin picks among them and must write a note.
 */
export function podiumOptions(rows: readonly StandingRow[]) {
  const first = rows.filter((r) => r.rank === 1).map((r) => r.team);
  const secondFor = (winner: number) => {
    const rest = rows.filter((r) => r.team !== winner);
    const top = Math.min(...rest.map((r) => r.rank));
    return rest.filter((r) => r.rank === top).map((r) => r.team);
  };
  return { first, secondFor };
}

/** Checks the admin's choice; `needsNote` when a tie had to be decided. */
export function checkPodium(rows: readonly StandingRow[], first: number, second: number) {
  const { first: firstOk, secondFor } = podiumOptions(rows);
  const secondOk = firstOk.includes(first) ? secondFor(first) : [];
  const ok = firstOk.includes(first) && secondOk.includes(second);
  return { ok, needsNote: firstOk.length > 1 || secondOk.length > 1 };
}

/** Final places: the chosen 1st and 2nd, then the table order (never better than 3rd). */
export function finalRanks(rows: readonly StandingRow[], first: number, second: number): Map<number, number> {
  const out = new Map<number, number>([
    [first, 1],
    [second, 2],
  ]);
  for (const r of rows) if (!out.has(r.team)) out.set(r.team, Math.max(3, r.rank));
  return out;
}
