/**
 * "Play together" groups of one tournament. Players in a group count as giving each other the
 * best social score (5) for this tournament, and the balancer tries to keep them in one team.
 */
export const GROUP_MAX = 4;

export type GroupEntry = { id: number; group: number | null };

/** Group id → label "A", "B", … and a color slot, ordered by group id (stable while groups exist). */
export function groupLabels(entries: GroupEntry[]): Map<number, { label: string; color: number }> {
  const ids = [...new Set(entries.flatMap((e) => (e.group === null ? [] : [e.group])))].sort((a, b) => a - b);
  return new Map(
    ids.map((g, i) => [g, { label: i < 26 ? String.fromCharCode(65 + i) : `Z${i - 25}`, color: i }]),
  );
}

/**
 * Result of putting `target` (and its group) together with `anchor` (and its group).
 * Returns the entry ids to set and the group id, or an error.
 */
export function mergeGroups(
  entries: GroupEntry[],
  anchorId: number,
  targetId: number,
  max = GROUP_MAX,
): { group: number; ids: number[] } | { error: "groupSame" | "groupTooBig" } {
  const anchor = entries.find((e) => e.id === anchorId);
  const target = entries.find((e) => e.id === targetId);
  if (!anchor || !target || anchorId === targetId) return { error: "groupSame" };
  if (anchor.group !== null && anchor.group === target.group) return { error: "groupSame" };
  const members = (e: GroupEntry) => (e.group === null ? [e.id] : entries.filter((x) => x.group === e.group).map((x) => x.id));
  const ids = [...new Set([...members(anchor), ...members(target)])];
  if (ids.length > max) return { error: "groupTooBig" };
  return { group: anchor.group ?? target.group ?? anchor.id, ids };
}

/** Entry ids whose group must be cleared when `id` leaves its group (itself, plus a lone remaining member). */
export function leaveGroup(entries: GroupEntry[], id: number): number[] {
  const e = entries.find((x) => x.id === id);
  if (!e || e.group === null) return [];
  const rest = entries.filter((x) => x.group === e.group && x.id !== id);
  return rest.length === 1 ? [id, rest[0].id] : [id];
}

/** Pairs ("a-b", a<b) of entry ids in the same group. */
export function togetherPairs(entries: GroupEntry[]): Set<string> {
  const byGroup = new Map<number, number[]>();
  for (const e of entries) if (e.group !== null) byGroup.set(e.group, [...(byGroup.get(e.group) ?? []), e.id]);
  const out = new Set<string>();
  for (const ids of byGroup.values())
    for (const a of ids) for (const b of ids) if (a < b) out.add(`${a}-${b}`);
  return out;
}
