/**
 * Round-robin schedule (PLAN.md §5).
 *
 * - Circle method: every team meets every other team once (twice for a double round robin).
 * - Order: matches are put into time slots (one match per pitch per slot). A branch-and-bound
 *   search orders them so that, where possible, no team plays two slots in a row, and the rest
 *   between a team's matches is spread evenly.
 * - Times are derived from the start time, match length and break.
 */

export type ScheduleSettings = {
  /** Minutes per match; null = fit the matches into the tournament's time. */
  matchMinutes: number | null;
  /** Minutes between two slots (changing teams). */
  breakMinutes: number;
  pitches: 1 | 2;
  /** Every pair meets twice. */
  double: boolean;
};

export const DEFAULT_SCHEDULE: ScheduleSettings = { matchMinutes: null, breakMinutes: 2, pitches: 1, double: false };
export const MATCH_MINUTES_FALLBACK = 12;
export const MATCH_MINUTES_MIN = 5;
export const MATCH_MINUTES_MAX = 45;

/** A pairing of two teams (0-based team numbers). */
export type Pairing = { home: number; away: number; leg: 1 | 2 };

/** All pairings by the circle method, round by round (round 1 first). */
export function roundRobin(n: number, double = false): Pairing[][] {
  if (n < 2) return [];
  const ids: (number | null)[] = Array.from({ length: n }, (_, i) => i);
  if (n % 2 === 1) ids.push(null); // a "bye": the team paired with it rests
  const m = ids.length;
  const rounds: Pairing[][] = [];
  for (let r = 0; r < m - 1; r++) {
    const round: Pairing[] = [];
    for (let i = 0; i < m / 2; i++) {
      const a = ids[i];
      const b = ids[m - 1 - i];
      if (a === null || b === null) continue;
      // alternate sides so no team is always "home"
      round.push((r + i) % 2 === 0 ? { home: a, away: b, leg: 1 } : { home: b, away: a, leg: 1 });
    }
    rounds.push(round);
    // rotate all but the first
    ids.splice(1, 0, ids.pop()!);
  }
  if (!double) return rounds;
  return [...rounds, ...rounds.map((round) => round.map((p) => ({ home: p.away, away: p.home, leg: 2 as const })))];
}

export type Slotted = Pairing & { slot: number; pitch: number };

/** How many matches can be played at the same time. */
export const perSlot = (n: number, pitches: number) => Math.max(1, Math.min(pitches, Math.floor(n / 2)));

/**
 * Orders all matches into slots. Cost = 100 per back-to-back appearance + Σ (rest before a
 * match)², so rests are short and even and nobody plays twice in a row where avoidable.
 * Deterministic.
 */
export function scheduleMatches(n: number, opts: { pitches?: number; double?: boolean; nodeLimit?: number } = {}): Slotted[] {
  const rounds = roundRobin(n, opts.double);
  if (rounds.length === 0) return [];
  const width = perSlot(n, opts.pitches ?? 1);
  const last = new Int32Array(n).fill(-1);
  const legs = opts.double ? [rounds.slice(0, rounds.length / 2).flat(), rounds.slice(rounds.length / 2).flat()] : [rounds.flat()];
  const out: Slotted[] = [];
  let slot = 0;
  // A second leg is ordered after the first, continuing from where each team's last match was.
  for (const matches of legs) {
    const leg = orderLeg(n, matches, width, slot, last, opts.nodeLimit ?? 150_000);
    for (const s of leg) {
      out.push(s);
      last[s.home] = Math.max(last[s.home], s.slot);
      last[s.away] = Math.max(last[s.away], s.slot);
    }
    slot = slotCount(out);
  }
  return out;
}

function orderLeg(n: number, matches: Pairing[], width: number, firstSlot: number, lastInit: Int32Array, nodeLimit: number): Slotted[] {
  const total = matches.length;
  const used = new Uint8Array(total);
  const last = Int32Array.from(lastInit); // slot of a team's latest match
  const inSlot = new Uint8Array(n); // team already plays in the current slot
  const seq: { m: number; slot: number; pitch: number }[] = [];
  let best: { m: number; slot: number; pitch: number }[] | null = null;
  let bestCost = Infinity;
  let nodes = 0;

  const stepCost = (t: number, slot: number) => {
    const l = last[t];
    if (l === slot - 1 && l >= 0) return 100;
    const rest = slot - Math.max(l, firstSlot - 1) - 1; // slots waited (from the start for a first match)
    return rest * rest;
  };

  const dfs = (placed: number, slot: number, filled: number, cost: number) => {
    if (cost >= bestCost || (best && nodes > nodeLimit)) return;
    nodes++;
    if (placed === total) {
      bestCost = cost;
      best = seq.map((s) => ({ ...s }));
      return;
    }
    const cands: { m: number; c: number }[] = [];
    for (let m = 0; m < total; m++) {
      if (used[m]) continue;
      const { home, away } = matches[m];
      if (inSlot[home] || inSlot[away]) continue;
      cands.push({ m, c: stepCost(home, slot) + stepCost(away, slot) });
    }
    if (cands.length === 0) {
      // nothing fits next to the matches already in this slot: start the next slot
      if (filled === 0) return;
      const playing: number[] = [];
      for (let t = 0; t < n; t++) if (inSlot[t]) playing.push(t);
      inSlot.fill(0);
      dfs(placed, slot + 1, 0, cost);
      for (const t of playing) inSlot[t] = 1;
      return;
    }
    cands.sort((a, b) => a.c - b.c || a.m - b.m);
    for (const { m, c } of cands) {
      const { home, away } = matches[m];
      const lh = last[home];
      const la = last[away];
      used[m] = 1;
      inSlot[home] = inSlot[away] = 1;
      last[home] = last[away] = slot;
      seq.push({ m, slot, pitch: filled });
      if (filled + 1 === width) {
        inSlot.fill(0);
        dfs(placed + 1, slot + 1, 0, cost + c);
        // put back the teams of this slot (seq holds every match placed in it)
        for (const s of seq) if (s.slot === slot) inSlot[matches[s.m].home] = inSlot[matches[s.m].away] = 1;
      } else {
        dfs(placed + 1, slot, filled + 1, cost + c);
      }
      seq.pop();
      last[home] = lh;
      last[away] = la;
      inSlot[home] = inSlot[away] = 0;
      used[m] = 0;
    }
  };
  dfs(0, firstSlot, 0, 0);
  return best!.map((s) => ({ ...matches[s.m], slot: s.slot, pitch: s.pitch }));
}

/** Number of times a team plays in two consecutive slots. */
export function backToBack(list: Slotted[]): number {
  const slots = new Map<number, Set<number>>();
  for (const s of list) {
    if (!slots.has(s.slot)) slots.set(s.slot, new Set());
    slots.get(s.slot)!.add(s.home).add(s.away);
  }
  let count = 0;
  for (const [slot, teams] of slots) {
    const next = slots.get(slot + 1);
    if (next) for (const t of teams) if (next.has(t)) count++;
  }
  return count;
}

export const slotCount = (list: { slot: number }[]) => (list.length ? Math.max(...list.map((s) => s.slot)) + 1 : 0);

/**
 * Match length: the configured value, or the longest whole minute that fits all slots
 * (with breaks between them) between start and end. Clamped to MATCH_MINUTES_MIN..MAX.
 */
export function matchMinutes(settings: ScheduleSettings, slots: number, startMs: number, endMs: number | null): number {
  if (settings.matchMinutes) return settings.matchMinutes;
  if (!endMs || slots === 0) return MATCH_MINUTES_FALLBACK;
  const total = (endMs - startMs) / 60000;
  const fit = Math.floor((total - settings.breakMinutes * (slots - 1)) / slots);
  return Math.min(MATCH_MINUTES_MAX, Math.max(MATCH_MINUTES_MIN, fit));
}

/** Start time (ms) of a slot. */
export const slotStart = (startMs: number, slot: number, minutes: number, breakMinutes: number) =>
  startMs + slot * (minutes + breakMinutes) * 60000;

/** Reads stored settings, falling back to defaults for anything missing or invalid. */
export function readScheduleSettings(raw: unknown): ScheduleSettings {
  const s = (raw && typeof raw === "object" ? (raw as Record<string, unknown>).schedule : undefined) as Record<string, unknown> | undefined;
  if (!s) return DEFAULT_SCHEDULE;
  const mm = typeof s.matchMinutes === "number" && s.matchMinutes >= MATCH_MINUTES_MIN && s.matchMinutes <= MATCH_MINUTES_MAX ? s.matchMinutes : null;
  const br = typeof s.breakMinutes === "number" && s.breakMinutes >= 0 && s.breakMinutes <= 30 ? s.breakMinutes : DEFAULT_SCHEDULE.breakMinutes;
  return { matchMinutes: mm, breakMinutes: br, pitches: s.pitches === 2 ? 2 : 1, double: s.double === true };
}
