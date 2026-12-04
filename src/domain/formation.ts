/**
 * 8v8 formations (PLAN.md §7): templates, the automatic lineup proposal and lineup checks.
 *
 * Coordinates are normalised: x 0 (left) … 1 (right), y 0 (opponent's goal) … 1 (own goal),
 * so a pitch looks the same on every screen.
 */
import type { Position } from "./positions";

export const TEMPLATE_IDS = ["3-3-1", "3-2-2", "2-3-2", "3-1-2-1", "2-4-1", "4-2-1", "custom"] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];
export const PITCH_SIZE = 8;

export type Slot = {
  /** Label shown on an empty slot. */
  label: Position;
  /** Positions that fit, best first. */
  accepts: Position[];
  x: number;
  y: number;
};

const GK: Slot = { label: "GK", accepts: ["GK"], x: 0.5, y: 0.9 };
const back3: Slot[] = [
  { label: "CB", accepts: ["CB", "DMF"], x: 0.2, y: 0.7 },
  { label: "CB", accepts: ["CB"], x: 0.5, y: 0.73 },
  { label: "CB", accepts: ["CB", "DMF"], x: 0.8, y: 0.7 },
];
const two = (label: Position, accepts: Position[], y: number): Slot[] => [
  { label, accepts, x: 0.3, y },
  { label, accepts, x: 0.7, y },
];

/** The fixed templates. "custom" has no slots: players are placed freely. */
export const TEMPLATES: Record<Exclude<TemplateId, "custom">, Slot[]> = {
  "3-3-1": [
    GK,
    ...back3,
    { label: "WING", accepts: ["WING", "AMF"], x: 0.14, y: 0.45 },
    { label: "DMF", accepts: ["DMF", "AMF"], x: 0.5, y: 0.5 },
    { label: "WING", accepts: ["WING", "AMF"], x: 0.86, y: 0.45 },
    { label: "ST", accepts: ["ST", "AMF", "WING"], x: 0.5, y: 0.18 },
  ],
  "3-2-2": [GK, ...back3, ...two("DMF", ["DMF", "AMF"], 0.48), ...two("ST", ["ST", "WING", "AMF"], 0.2)],
  "2-3-2": [
    GK,
    ...two("CB", ["CB", "DMF"], 0.7),
    { label: "WING", accepts: ["WING", "AMF"], x: 0.14, y: 0.46 },
    { label: "DMF", accepts: ["DMF", "AMF", "CB"], x: 0.5, y: 0.5 },
    { label: "WING", accepts: ["WING", "AMF"], x: 0.86, y: 0.46 },
    ...two("ST", ["ST", "AMF", "WING"], 0.2),
  ],
  "3-1-2-1": [
    GK,
    ...back3,
    { label: "DMF", accepts: ["DMF", "CB"], x: 0.5, y: 0.54 },
    { label: "AMF", accepts: ["AMF", "WING"], x: 0.26, y: 0.36 },
    { label: "AMF", accepts: ["AMF", "WING"], x: 0.74, y: 0.36 },
    { label: "ST", accepts: ["ST", "AMF"], x: 0.5, y: 0.16 },
  ],
  "2-4-1": [
    GK,
    ...two("CB", ["CB", "DMF"], 0.7),
    { label: "WING", accepts: ["WING", "AMF"], x: 0.12, y: 0.45 },
    { label: "DMF", accepts: ["DMF", "AMF", "CB"], x: 0.37, y: 0.5 },
    { label: "AMF", accepts: ["AMF", "DMF"], x: 0.63, y: 0.5 },
    { label: "WING", accepts: ["WING", "AMF"], x: 0.88, y: 0.45 },
    { label: "ST", accepts: ["ST", "AMF", "WING"], x: 0.5, y: 0.18 },
  ],
  "4-2-1": [
    GK,
    // full-backs: a CB or a winger who defends
    { label: "CB", accepts: ["CB", "WING", "DMF"], x: 0.12, y: 0.66 },
    { label: "CB", accepts: ["CB", "DMF"], x: 0.37, y: 0.72 },
    { label: "CB", accepts: ["CB", "DMF"], x: 0.63, y: 0.72 },
    { label: "CB", accepts: ["CB", "WING", "DMF"], x: 0.88, y: 0.66 },
    { label: "DMF", accepts: ["DMF", "AMF"], x: 0.33, y: 0.46 },
    { label: "AMF", accepts: ["AMF", "DMF", "WING"], x: 0.67, y: 0.44 },
    { label: "ST", accepts: ["ST", "AMF", "WING"], x: 0.5, y: 0.18 },
  ],
};

export const slotsOf = (template: TemplateId): Slot[] => (template === "custom" ? [] : TEMPLATES[template]);

export type LineupPlayer = {
  id: number;
  /** Position given in the team builder. */
  position: Position;
  /** The player's own positions (max 2), best first. */
  positions: Position[];
  score: number;
};

/**
 * A saved lineup. For a template, `slots[i]` is the player in slot i (or null); for "custom",
 * `free` holds the players on the pitch with their coordinates. Everyone else is on the bench.
 */
export type Lineup = {
  template: TemplateId;
  slots: (number | null)[];
  free: { id: number; x: number; y: number }[];
  bench: number[];
};

const NEAR: Partial<Record<Position, Position[]>> = {
  CB: ["DMF"],
  DMF: ["CB", "AMF"],
  AMF: ["DMF", "WING", "ST"],
  WING: ["AMF", "ST"],
  ST: ["AMF", "WING"],
};

/** How well a player fits a slot (higher is better). */
export function fit(slot: Slot, p: LineupPlayer): number {
  const canKeep = p.position === "GK" || p.positions.includes("GK");
  const canField = p.position !== "GK" || p.positions.some((x) => x !== "GK");
  if (slot.label === "GK" ? !canKeep : !canField) return -20; // never a field player in goal or a pure keeper in the field
  let base: number;
  const a = slot.accepts.indexOf(p.position);
  if (a >= 0) base = 10 - a;
  else {
    const own = p.positions.map((x) => slot.accepts.indexOf(x)).filter((i) => i >= 0);
    if (own.length) base = 7 - Math.min(...own);
    else if (slot.accepts.some((x) => NEAR[p.position]?.includes(x))) base = 2;
    else base = 0;
  }
  return base + 0.05 * p.score;
}

const EMPTY_SLOT = -5;

/** Best assignment of players to the slots of a template (DP over filled-slot sets). */
export function assign(slots: Slot[], players: readonly LineupPlayer[]): { value: number; slots: (number | null)[] } {
  const k = slots.length;
  const full = 1 << k;
  const n = players.length;
  // dp[i][mask] = best value using the first i players with `mask` slots filled
  const dp: Float64Array[] = Array.from({ length: n + 1 }, () => new Float64Array(full).fill(-Infinity));
  const choice: Int8Array[] = Array.from({ length: n + 1 }, () => new Int8Array(full).fill(-2));
  dp[0][0] = 0;
  for (let i = 0; i < n; i++) {
    for (let mask = 0; mask < full; mask++) {
      const v = dp[i][mask];
      if (v === -Infinity) continue;
      // bench
      if (v > dp[i + 1][mask]) {
        dp[i + 1][mask] = v;
        choice[i + 1][mask] = -1;
      }
      for (let s = 0; s < k; s++) {
        if (mask & (1 << s)) continue;
        const next = mask | (1 << s);
        const w = v + fit(slots[s], players[i]);
        if (w > dp[i + 1][next]) {
          dp[i + 1][next] = w;
          choice[i + 1][next] = s;
        }
      }
    }
  }
  let best = -Infinity;
  let bestMask = 0;
  for (let mask = 0; mask < full; mask++) {
    if (dp[n][mask] === -Infinity) continue;
    let empty = 0;
    for (let s = 0; s < k; s++) if (!(mask & (1 << s))) empty++;
    const v = dp[n][mask] + EMPTY_SLOT * empty;
    if (v > best + 1e-9) {
      best = v;
      bestMask = mask;
    }
  }
  const out: (number | null)[] = Array(k).fill(null);
  let mask = bestMask;
  for (let i = n; i > 0; i--) {
    const s = choice[i][mask];
    if (s >= 0) {
      out[s] = players[i - 1].id;
      mask &= ~(1 << s);
    }
  }
  return { value: best, slots: out };
}

const benchOf = (players: readonly LineupPlayer[], onPitch: Iterable<number | null>) => {
  const set = new Set(onPitch);
  return players.filter((p) => !set.has(p.id)).sort((a, b) => b.score - a.score || a.id - b.id).map((p) => p.id);
};

/** Automatic proposal: the template that fits the team best, players placed by position. */
export function proposeLineup(players: readonly LineupPlayer[]): Lineup {
  const sorted = [...players].sort((a, b) => a.id - b.id);
  let best: { template: Exclude<TemplateId, "custom">; value: number; slots: (number | null)[] } | null = null;
  for (const template of Object.keys(TEMPLATES) as Exclude<TemplateId, "custom">[]) {
    const r = assign(TEMPLATES[template], sorted);
    if (!best || r.value > best.value + 1e-9) best = { template, ...r };
  }
  return { template: best!.template, slots: best!.slots, free: [], bench: benchOf(players, best!.slots) };
}

/**
 * Switches a lineup to another template. Players on the pitch stay on the pitch (placed by
 * position); the bench stays the bench, except to fill slots left empty.
 */
export function changeTemplate(lineup: Lineup, template: TemplateId, players: readonly LineupPlayer[]): Lineup {
  const onPitch = pitchIds(lineup);
  if (template === "custom") {
    return { template, slots: [], free: placed(lineup).map(({ id, x, y }) => ({ id, x, y })), bench: lineup.bench };
  }
  const byId = new Map(players.map((p) => [p.id, p]));
  const first = assign(TEMPLATES[template], onPitch.map((id) => byId.get(id)!).filter(Boolean));
  let slots = first.slots;
  const empty = slots.filter((s) => s === null).length;
  if (empty > 0 && lineup.bench.length > 0) {
    // fill the gaps from the bench
    const filled = new Set(slots.filter((s): s is number => s !== null));
    const free = TEMPLATES[template].map((s, i) => ({ s, i })).filter(({ i }) => slots[i] === null);
    const r = assign(free.map((f) => f.s), lineup.bench.map((id) => byId.get(id)!).filter(Boolean));
    slots = [...slots];
    r.slots.forEach((id, j) => {
      if (id !== null && !filled.has(id)) slots[free[j].i] = id;
    });
  }
  return { template, slots, free: [], bench: benchOf(players, slots) };
}

export function pitchIds(l: Lineup): number[] {
  return l.template === "custom" ? l.free.map((f) => f.id) : l.slots.filter((s): s is number => s !== null);
}

/** Players on the pitch with their coordinates (slot index for templates). */
export function placed(l: Lineup): { id: number; x: number; y: number; slot?: number }[] {
  if (l.template === "custom") return l.free.map((f) => ({ ...f }));
  const slots = TEMPLATES[l.template];
  return l.slots.flatMap((id, i) => (id === null ? [] : [{ id, x: slots[i].x, y: slots[i].y, slot: i }]));
}

const inUnit = (v: number) => Number.isFinite(v) && v >= 0 && v <= 1;

/** A lineup is valid when every team player appears exactly once and the pitch holds at most 8. */
export function validLineup(l: Lineup, teamIds: readonly number[]): boolean {
  if (!TEMPLATE_IDS.includes(l.template)) return false;
  if (l.template === "custom") {
    if (l.slots.length !== 0 || l.free.length > PITCH_SIZE || !l.free.every((f) => inUnit(f.x) && inUnit(f.y))) return false;
  } else if (l.slots.length !== TEMPLATES[l.template].length || l.free.length !== 0) return false;
  const all = [...pitchIds(l), ...l.bench];
  const team = new Set(teamIds);
  return all.length === team.size && new Set(all).size === all.length && all.every((id) => team.has(id));
}

/**
 * Brings a saved lineup in line with the current team (players removed or added since):
 * unknown players are dropped, new players go to the bench. Returns null when nothing is saved.
 */
export function reconcile(l: Lineup | null, teamIds: readonly number[]): Lineup | null {
  if (!l) return null;
  const team = new Set(teamIds);
  const slots = l.slots.map((s) => (s !== null && team.has(s) ? s : null));
  const free = l.free.filter((f) => team.has(f.id));
  const bench = l.bench.filter((id) => team.has(id));
  const seen = new Set([...slots, ...free.map((f) => f.id), ...bench]);
  for (const id of teamIds) if (!seen.has(id)) bench.push(id);
  return { template: l.template, slots, free, bench };
}

/** Whether a player can play in a slot (one of their positions fits). No slot (custom) always fits. */
export const fitsSlot = (slot: Slot | undefined, p: LineupPlayer) => !slot || slot.accepts.includes(p.position) || p.positions.some((x) => slot.accepts.includes(x));

// ---------------------------------------------------------------------------
// Editing

const clamp = (v: number) => Math.min(0.95, Math.max(0.05, v));
const round = (v: number) => Math.round(v * 1000) / 1000;

/** Where a player is: a template slot, free on the pitch (custom), or the bench. */
type Place = { kind: "slot"; i: number } | { kind: "free" } | { kind: "bench" };
/** What a player was moved to (dropped on or tapped). */
export type MoveTarget = { kind: "slot"; i: number } | { kind: "player"; id: number } | { kind: "bench" } | { kind: "pitch"; x: number; y: number };


function placeOf(l: Lineup, id: number): Place {
  if (l.template === "custom") return l.free.some((f) => f.id === id) ? { kind: "free" } : { kind: "bench" };
  const i = l.slots.indexOf(id);
  return i >= 0 ? { kind: "slot", i } : { kind: "bench" };
}

/** Applies one move; returns the new lineup, or null if the move is not possible. */
export function moveInLineup(l: Lineup, id: number, target: MoveTarget): Lineup | null {
  const from = placeOf(l, id);
  const bench = [...l.bench];
  if (target.kind === "player") {
    if (target.id === id) return null;
    const other = placeOf(l, target.id);
    // swap the two players, whatever their places
    if (l.template === "custom") {
      const free = l.free.map((f) => (f.id === id ? { ...f, id: target.id } : f.id === target.id ? { ...f, id } : f));
      const b = bench.map((x) => (x === id ? target.id : x === target.id ? id : x));
      return { ...l, free, bench: b };
    }
    const slots = [...l.slots];
    if (from.kind === "slot") slots[from.i] = target.id;
    if (other.kind === "slot") slots[other.i] = id;
    const b = bench.map((x) => (x === id ? target.id : x === target.id ? id : x));
    return { ...l, slots, bench: b };
  }
  if (target.kind === "bench") {
    if (from.kind === "bench") return null;
    if (from.kind === "slot") {
      const slots = [...l.slots];
      slots[from.i] = null;
      return { ...l, slots, bench: [...bench, id] };
    }
    return { ...l, free: l.free.filter((f) => f.id !== id), bench: [...bench, id] };
  }
  if (target.kind === "slot") {
    const slots = [...l.slots];
    const occupant = slots[target.i];
    if (occupant === id) return null;
    if (occupant !== null) return moveInLineup(l, id, { kind: "player", id: occupant });
    if (from.kind === "slot") slots[from.i] = null;
    slots[target.i] = id;
    return { ...l, slots, bench: bench.filter((x) => x !== id) };
  }
  // free placement (custom)
  const spot = { id, x: round(clamp(target.x)), y: round(clamp(target.y)) };
  if (from.kind === "free") return { ...l, free: l.free.map((f) => (f.id === id ? spot : f)) };
  if (l.free.length >= PITCH_SIZE) return null;
  return { ...l, free: [...l.free, spot], bench: bench.filter((x) => x !== id) };
}
