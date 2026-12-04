/**
 * Team balancer (PLAN.md §4). Pure, deterministic for a given seed.
 *
 * 1. Goalkeepers: the best k GK-capable players are snake-drafted, one per team.
 * 2. Everyone else is dealt out by position group (snake order, smallest team first).
 * 3. Local search (simulated annealing): swap two players, move one player
 *    (team sizes stay within 1), or switch a player to their other position.
 * 4. Several restarts; the best distinct results are returned.
 *
 * Cost = α·stddev(power per 8) + β·position spread + γ·teams without GK
 *      + δ·pairs who were teammates last week + ε·teams without a LEAD
 *      + ζ·players on their secondary position
 *      + η·"play together" pairs split over different teams (η is huge: groups stay together;
 *        only the admin can split them by hand in the team builder)
 */
import type { Position } from "./positions";
import { MORALE_WEIGHT, SCORE_WEIGHT, moraleFrom } from "./team";
import type { Lines } from "./strength";

export const GROUPS = ["GK", "DEF", "WIDE", "MID", "ATT"] as const;
export type Group = (typeof GROUPS)[number];
export const groupOf = (p: Position): Group =>
  p === "GK" ? "GK" : p === "CB" ? "DEF" : p === "WING" ? "WIDE" : p === "ST" ? "ATT" : "MID";

export type BalancePlayer = {
  /** Registration id (unique per tournament). */
  id: number;
  /** Member id, or null for guests (guests have no social ratings). */
  memberId: number | null;
  /** 1–2 positions, primary first. */
  positions: Position[];
  /** Score (1–10) per position; a missing score falls back to the player's best known score, else 5. */
  scores: Partial<Record<Position, number>>;
  isLead: boolean;
  /** Defensive/offensive strength per position (display only; not part of the cost). Falls back to the position score. */
  lines?: Partial<Record<Position, Lines>>;
};

export type Assignment = { playerId: number; position: Position };
export type TeamPlan = Assignment[];

export type BalanceWeights = {
  alpha: number;
  beta: number;
  gamma: number;
  delta: number;
  epsilon: number;
  zeta: number;
  eta: number;
};
export const DEFAULT_BALANCE_WEIGHTS: BalanceWeights = { alpha: 1, beta: 2, gamma: 10, delta: 0.2, epsilon: 3, zeta: 0.3, eta: 1000 };

export type BalanceOptions = {
  seed?: number;
  restarts?: number;
  iterations?: number;
  proposals?: number;
  weights?: Partial<BalanceWeights>;
  /** Social rating rater → ratee (members only), 1–5. */
  social?: (raterMemberId: number, rateeMemberId: number) => number | undefined;
  /** Member-id pairs ("a-b" with a<b) who were teammates last week. */
  lastWeekPairs?: Set<string>;
  /**
   * Player-id pairs ("a-b" with a<b) who asked to play together. They count as rating each
   * other 5 (social), and splitting them costs η per pair (more than anything else, so the
   * balancer never splits a group).
   */
  togetherPairs?: Set<string>;
};

export type TeamStats = {
  size: number;
  power: number;
  powerPer8: number;
  avgTotal: number;
  /** Team morale 1–10; undefined below 2 players. */
  morale: number | undefined;
  groups: Record<Group, number>;
  leads: number;
  /** Players on their secondary position. */
  offPrimary: number;
  /** Sum of the players' defensive / offensive strength (1–10 each), scaled to 8 players. */
  defense: number;
  offense: number;
};

export type Proposal = { teams: TeamPlan[]; cost: number; stats: TeamStats[] };

export const NEUTRAL_SCORE = 5;
export const TEAM_SIZE_WARNING = 7;
export const MAX_TEAMS = 6;

/** Suggested number of teams: 30–37 → 4, 38–45 → 5, 46+ → 6 (fewer players → ~8 per team). */
export function suggestTeams(players: number): number {
  if (players >= 46) return 6;
  if (players >= 38) return 5;
  if (players >= 30) return 4;
  return Math.max(2, Math.round(players / 8));
}

export const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

export function scoreAt(p: BalancePlayer, pos: Position): number {
  const s = p.scores[pos];
  if (s !== undefined) return s;
  const known = Object.values(p.scores).filter((v): v is number => v !== undefined);
  return known.length ? Math.max(...known) : NEUTRAL_SCORE;
}

/** Small fast seeded RNG. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Evaluation

/** Pre-computed lookups for fast evaluation (index-based). */
class Model {
  readonly n: number;
  readonly social: Float64Array; // n×n, s(i→j) when given, else 0
  readonly given: Uint8Array; // n×n, 1 when s(i→j) exists
  readonly lastWeek: Uint8Array; // n×n
  readonly together: Uint8Array; // n×n
  readonly togetherTotal: number; // number of together pairs (a<b)
  readonly index = new Map<number, number>();
  constructor(
    readonly players: BalancePlayer[],
    readonly w: BalanceWeights,
    opts: BalanceOptions,
  ) {
    const n = (this.n = players.length);
    players.forEach((p, i) => this.index.set(p.id, i));
    this.social = new Float64Array(n * n);
    this.given = new Uint8Array(n * n);
    this.lastWeek = new Uint8Array(n * n);
    this.together = new Uint8Array(n * n);
    let togetherTotal = 0;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        if (opts.togetherPairs?.has(pairKey(players[i].id, players[j].id))) {
          this.together[i * n + j] = 1;
          this.social[i * n + j] = 5;
          this.given[i * n + j] = 1;
          if (i < j) togetherTotal++;
          continue;
        }
        const a = players[i].memberId;
        const b = players[j].memberId;
        if (a === null || b === null) continue;
        const s = opts.social?.(a, b);
        if (s !== undefined) {
          this.social[i * n + j] = s;
          this.given[i * n + j] = 1;
        }
        if (opts.lastWeekPairs?.has(pairKey(a, b))) this.lastWeek[i * n + j] = 1;
      }
    this.togetherTotal = togetherTotal;
  }

  stats(team: { idx: number; pos: Position }[]): TeamStats & { lastWeek: number; together: number } {
    const n = this.n;
    let sum = 0;
    let leads = 0;
    let social = 0;
    let given = 0;
    let pairs = 0;
    let lastWeek = 0;
    let together = 0;
    let offPrimary = 0;
    let def = 0;
    let off = 0;
    const groups: Record<Group, number> = { GK: 0, DEF: 0, WIDE: 0, MID: 0, ATT: 0 };
    for (const a of team) {
      const p = this.players[a.idx];
      sum += scoreAt(p, a.pos);
      if (p.isLead) leads++;
      if (a.pos !== p.positions[0]) offPrimary++;
      const lines = p.lines?.[a.pos];
      def += lines?.def ?? scoreAt(p, a.pos);
      off += lines?.off ?? scoreAt(p, a.pos);
      groups[groupOf(a.pos)]++;
      for (const b of team)
        if (a.idx !== b.idx) {
          social += this.social[a.idx * n + b.idx];
          given += this.given[a.idx * n + b.idx];
          pairs++;
          if (a.idx < b.idx) {
            lastWeek += this.lastWeek[a.idx * n + b.idx];
            together += this.together[a.idx * n + b.idx];
          }
        }
    }
    const size = team.length;
    const morale = pairs ? moraleFrom(social, given) : undefined;
    const power = SCORE_WEIGHT * sum + MORALE_WEIGHT * size * (morale ?? 5.5);
    return {
      size,
      power,
      powerPer8: size ? (power * 8) / size : 0,
      avgTotal: size ? sum / size : 0,
      morale,
      groups,
      leads,
      offPrimary,
      defense: size ? (def * 8) / size : 0,
      offense: size ? (off * 8) / size : 0,
      lastWeek,
      together,
    };
  }

  cost(all: ReturnType<Model["stats"]>[], groupTotals: Record<Group, number>): number {
    const k = all.length;
    const mean = all.reduce((s, t) => s + t.powerPer8, 0) / k;
    const sd = Math.sqrt(all.reduce((s, t) => s + (t.powerPer8 - mean) ** 2, 0) / k);
    let spread = 0;
    for (const g of GROUPS) {
      const m = groupTotals[g] / k;
      for (const t of all) spread += Math.abs(t.groups[g] - m);
    }
    const noGk = all.filter((t) => t.groups.GK === 0).length;
    const lastWeek = all.reduce((s, t) => s + t.lastWeek, 0);
    const noLead = all.filter((t) => t.leads === 0).length;
    const off = all.reduce((s, t) => s + t.offPrimary, 0);
    const split = this.togetherTotal - all.reduce((s, t) => s + t.together, 0);
    const { alpha, beta, gamma, delta, epsilon, zeta, eta } = this.w;
    return alpha * sd + beta * spread + gamma * noGk + delta * lastWeek + epsilon * noLead + zeta * off + eta * split;
  }
}

function groupTotalsOf(teams: { pos: Position }[][]): Record<Group, number> {
  const out: Record<Group, number> = { GK: 0, DEF: 0, WIDE: 0, MID: 0, ATT: 0 };
  for (const t of teams) for (const a of t) out[groupOf(a.pos)]++;
  return out;
}

/** Stats and cost of a given split (used for manual edits). Unknown player ids are ignored. */
export function evaluate(players: BalancePlayer[], teams: TeamPlan[], opts: BalanceOptions = {}) {
  const model = new Model(players, { ...DEFAULT_BALANCE_WEIGHTS, ...opts.weights }, opts);
  const internal = teams.map((t) =>
    t.filter((a) => model.index.has(a.playerId)).map((a) => ({ idx: model.index.get(a.playerId)!, pos: a.position })),
  );
  const stats = internal.map((t) => model.stats(t));
  const cost = teams.length ? model.cost(stats, groupTotalsOf(internal)) : 0;
  return { cost, stats: stats.map(({ lastWeek, together, ...s }) => (void lastWeek, void together, s as TeamStats)) };
}

// ---------------------------------------------------------------------------
// Search

type Slot = { idx: number; pos: Position };

/** Connected "play together" groups as a group number per player index (-1 = none). */
function togetherGroups(model: Model): Int32Array {
  const n = model.n;
  const g = new Int32Array(n).fill(-1);
  let next = 0;
  for (let i = 0; i < n; i++) {
    if (g[i] !== -1) continue;
    let has = false;
    for (let j = 0; j < n; j++) if (model.together[i * n + j]) has = true;
    if (!has) continue;
    // flood fill
    const stack = [i];
    g[i] = next;
    while (stack.length) {
      const a = stack.pop()!;
      for (let b = 0; b < n; b++)
        if (model.together[a * n + b] && g[b] === -1) {
          g[b] = next;
          stack.push(b);
        }
    }
    next++;
  }
  return g;
}

function initialSplit(model: Model, k: number, rnd: () => number): Slot[][] {
  const teams: Slot[][] = Array.from({ length: k }, () => []);
  const players = model.players;
  const jitter = () => (rnd() - 0.5) * 0.8;
  const group = togetherGroups(model);
  const teamSum = (t: Slot[]) => t.reduce((s, a) => s + scoreAt(players[a.idx], a.pos), 0);

  // 1. Goalkeepers, best first, one per team (snake by GK score).
  //    At most one keeper per "play together" group: a group always stays in one team, even if
  //    that leaves another team without a goalkeeper.
  const gkCapable = players
    .map((p, idx) => ({ p, idx }))
    .filter(({ p }) => p.positions.includes("GK"))
    .sort((a, b) => scoreAt(b.p, "GK") + jitter() - scoreAt(a.p, "GK"));
  const taken = new Set<number>();
  // GK-only players first, so dual-role players stay available for the field.
  const ordered = [...gkCapable.filter(({ p }) => p.positions.length === 1), ...gkCapable.filter(({ p }) => p.positions.length > 1)];
  const chosen: typeof ordered = [];
  const groupsWithKeeper = new Set<number>();
  for (const c of ordered) {
    if (chosen.length >= k) break;
    const g = group[c.idx];
    if (g !== -1 && groupsWithKeeper.has(g)) continue;
    chosen.push(c);
    if (g !== -1) groupsWithKeeper.add(g);
  }
  const keepers = chosen.sort((a, b) => scoreAt(b.p, "GK") - scoreAt(a.p, "GK"));
  keepers.forEach(({ idx }, i) => {
    const round = Math.floor(i / k);
    const t = round % 2 === 0 ? i % k : k - 1 - (i % k);
    teams[t].push({ idx, pos: "GK" });
    taken.add(idx);
  });

  const posFor = (idx: number): Position => players[idx].positions.find((x) => x !== "GK") ?? "GK";

  // 2. "Play together" groups go in one team: the team of their keeper, else the smallest/weakest team.
  const groupIds = [...new Set([...group].filter((g) => g !== -1))];
  for (const g of groupIds) {
    const membersIdx = [...group.keys()].filter((i) => group[i] === g && !taken.has(i));
    if (membersIdx.length === 0) continue;
    const placed = teams.findIndex((t) => t.some((a) => group[a.idx] === g));
    const target =
      placed >= 0
        ? placed
        : teams
            .map((t, i) => ({ i, size: t.length, sum: teamSum(t) + jitter() }))
            .sort((a, b) => a.size - b.size || a.sum - b.sum)[0].i;
    for (const idx of membersIdx) {
      teams[target].push({ idx, pos: posFor(idx) });
      taken.add(idx);
    }
  }

  // 3. Field players by group of their primary field position, strongest first.
  const rest = players
    .map((p, idx) => {
      const pos = posFor(idx);
      return { idx, pos, score: scoreAt(p, pos) + jitter() };
    })
    .filter(({ idx }) => !taken.has(idx));
  const order: Group[] = [...GROUPS];
  for (const g of order) {
    const pool = rest.filter((r) => groupOf(r.pos) === g).sort((a, b) => b.score - a.score);
    let forward = rnd() < 0.5;
    for (const r of pool) {
      // Smallest team first; among those, the weakest (sum of scores), direction alternates.
      const candidates = teams
        .map((t, i) => ({ i, size: t.length, sum: teamSum(t) }))
        .sort((a, b) => a.size - b.size || (forward ? a.sum - b.sum : b.sum - a.sum) || a.i - b.i);
      teams[candidates[0].i].push({ idx: r.idx, pos: r.pos });
      forward = !forward;
    }
  }
  return teams;
}

function anneal(model: Model, teams: Slot[][], iterations: number, rnd: () => number) {
  const k = teams.length;
  let stats = teams.map((t) => model.stats(t));
  let totals = groupTotalsOf(teams);
  let cost = model.cost(stats, totals);
  let best = { cost, teams: teams.map((t) => t.slice()) };
  const t0 = 1.5;
  const t1 = 0.01;

  for (let it = 0; it < iterations; it++) {
    const temp = t0 * Math.pow(t1 / t0, it / iterations);
    const a = Math.floor(rnd() * k);
    let b = Math.floor(rnd() * (k - 1));
    if (b >= a) b++;
    const ta = teams[a];
    const tb = teams[b];
    if (ta.length === 0) continue;
    const ia = Math.floor(rnd() * ta.length);
    const roll = rnd();
    let undo: () => void;
    let changed: number[];

    if (roll < 0.15) {
      // Switch to the other position.
      const slot = ta[ia];
      const other = model.players[slot.idx].positions.find((p) => p !== slot.pos);
      if (!other) continue;
      const prev = slot.pos;
      ta[ia] = { idx: slot.idx, pos: other };
      undo = () => (ta[ia] = { idx: slot.idx, pos: prev });
      changed = [a];
    } else if (roll < 0.3) {
      // Move one player, if sizes stay within 1.
      const sizes = teams.map((t) => t.length);
      sizes[a]--;
      sizes[b]++;
      if (Math.max(...sizes) - Math.min(...sizes) > 1) continue;
      const [slot] = ta.splice(ia, 1);
      tb.push(slot);
      undo = () => {
        tb.pop();
        ta.splice(ia, 0, slot);
      };
      changed = [a, b];
    } else {
      if (tb.length === 0) continue;
      const ib = Math.floor(rnd() * tb.length);
      const sa = ta[ia];
      const sb = tb[ib];
      ta[ia] = sb;
      tb[ib] = sa;
      undo = () => {
        ta[ia] = sa;
        tb[ib] = sb;
      };
      changed = [a, b];
    }

    const nextStats = stats.slice();
    for (const c of changed) nextStats[c] = model.stats(teams[c]);
    const nextTotals = roll < 0.15 ? groupTotalsOf(teams) : totals;
    const nextCost = model.cost(nextStats, nextTotals);
    if (nextCost <= cost || rnd() < Math.exp((cost - nextCost) / temp)) {
      stats = nextStats;
      totals = nextTotals;
      cost = nextCost;
      if (cost < best.cost - 1e-12) best = { cost, teams: teams.map((t) => t.slice()) };
    } else {
      undo();
    }
  }
  return best;
}

/** Number of players who would have to change team to turn split A into split B. */
export function splitDistance(a: number[][], b: number[][]): number {
  const teamOf = new Map<number, number>();
  b.forEach((t, i) => t.forEach((id) => teamOf.set(id, i)));
  // Greedy matching of teams by overlap.
  const overlaps: { i: number; j: number; n: number }[] = [];
  a.forEach((t, i) => {
    const counts = new Map<number, number>();
    for (const id of t) {
      const j = teamOf.get(id);
      if (j !== undefined) counts.set(j, (counts.get(j) ?? 0) + 1);
    }
    for (const [j, n] of counts) overlaps.push({ i, j, n });
  });
  overlaps.sort((x, y) => y.n - x.n);
  const usedA = new Set<number>();
  const usedB = new Set<number>();
  let kept = 0;
  for (const o of overlaps)
    if (!usedA.has(o.i) && !usedB.has(o.j)) {
      usedA.add(o.i);
      usedB.add(o.j);
      kept += o.n;
    }
  return a.reduce((s, t) => s + t.length, 0) - kept;
}

export const MIN_PROPOSAL_DISTANCE = 3;

/** Generates up to `proposals` distinct balanced splits, best first. */
export function balance(players: BalancePlayer[], k: number, opts: BalanceOptions = {}): Proposal[] {
  if (k < 2 || players.length < k) return [];
  const weights = { ...DEFAULT_BALANCE_WEIGHTS, ...opts.weights };
  const model = new Model(players, weights, opts);
  const rnd = mulberry32(opts.seed ?? 1);
  const restarts = opts.restarts ?? 20;
  const iterations = opts.iterations ?? 5000;
  const want = opts.proposals ?? 3;

  const results: { cost: number; teams: Slot[][] }[] = [];
  for (let r = 0; r < restarts; r++) results.push(anneal(model, initialSplit(model, k, rnd), iterations, rnd));
  results.sort((x, y) => x.cost - y.cost);

  const ids = (teams: Slot[][]) => teams.map((t) => t.map((s) => s.idx));
  const picked: typeof results = [];
  for (const r of results) {
    if (picked.length >= want) break;
    if (picked.every((p) => splitDistance(ids(p.teams), ids(r.teams)) >= MIN_PROPOSAL_DISTANCE)) picked.push(r);
  }

  return picked.map((r) => {
    // Strongest team first; players within a team by position group, then score.
    const teams = r.teams
      .map((t) =>
        t
          .slice()
          .sort(
            (x, y) =>
              GROUPS.indexOf(groupOf(x.pos)) - GROUPS.indexOf(groupOf(y.pos)) ||
              scoreAt(players[y.idx], y.pos) - scoreAt(players[x.idx], x.pos),
          )
          .map((s) => ({ playerId: players[s.idx].id, position: s.pos })),
      );
    const ev = evaluate(players, teams, { ...opts, weights });
    return { teams, cost: ev.cost, stats: ev.stats };
  });
}
