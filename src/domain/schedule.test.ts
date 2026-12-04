import { describe, expect, it } from "vitest";
import { backToBack, matchMinutes, readScheduleSettings, roundRobin, scheduleMatches, slotCount, slotStart, DEFAULT_SCHEDULE } from "./schedule";

const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

describe("roundRobin", () => {
  for (const [n, count] of [[2, 1], [3, 3], [4, 6], [5, 10], [6, 15]] as const) {
    it(`gives every pair of ${n} teams exactly one match (${count})`, () => {
      const all = roundRobin(n).flat();
      expect(all).toHaveLength(count);
      expect(new Set(all.map((p) => pairKey(p.home, p.away))).size).toBe(count);
      for (const round of roundRobin(n)) {
        const teams = round.flatMap((p) => [p.home, p.away]);
        expect(new Set(teams).size).toBe(teams.length);
      }
    });
  }
  it("plays every pair twice with swapped sides in a double round robin", () => {
    const all = roundRobin(4, true).flat();
    expect(all).toHaveLength(12);
    for (const p of all.filter((x) => x.leg === 1)) expect(all.some((q) => q.leg === 2 && q.home === p.away && q.away === p.home)).toBe(true);
  });
});

describe("scheduleMatches", () => {
  // With 4 teams on one pitch only 3 of the 5 changes can swap both teams, so 2 back-to-backs is the minimum.
  for (const [n, minimum] of [[4, 2], [5, 0], [6, 0]] as const) {
    it(`orders ${n} teams on one pitch with the fewest back-to-back matches (${minimum})`, () => {
      const s = scheduleMatches(n);
      expect(s).toHaveLength((n * (n - 1)) / 2);
      expect(backToBack(s)).toBe(minimum);
      expect(s.map((x) => x.slot)).toEqual(s.map((_, i) => i));
    });
  }
  it("spreads the matches of 4 teams evenly over 6 slots", () => {
    const s = scheduleMatches(4);
    expect(slotCount(s)).toBe(6);
    // every team plays 3 times, rests are short and even: never more than 2 slots in a row
    for (let t = 0; t < 4; t++) {
      const slots = s.filter((x) => x.home === t || x.away === t).map((x) => x.slot);
      expect(slots).toHaveLength(3);
      for (let i = 1; i < slots.length; i++) expect(slots[i] - slots[i - 1]).toBeLessThanOrEqual(3);
    }
  });
  it("uses two pitches: no team twice in one slot", () => {
    for (const n of [4, 5, 6]) {
      const s = scheduleMatches(n, { pitches: 2 });
      const bySlot = new Map<number, number[]>();
      for (const x of s) bySlot.set(x.slot, [...(bySlot.get(x.slot) ?? []), x.home, x.away]);
      for (const teams of bySlot.values()) expect(new Set(teams).size).toBe(teams.length);
      expect(slotCount(s)).toBeLessThanOrEqual(Math.ceil(s.length / 2) + 1);
    }
  });
  it("handles 3 teams (back-to-back unavoidable) and 2 teams", () => {
    expect(scheduleMatches(3)).toHaveLength(3);
    expect(scheduleMatches(2)).toEqual([{ home: 0, away: 1, leg: 1, slot: 0, pitch: 0 }]);
  });
  it("orders a double round robin of 6 teams quickly and without back-to-back", () => {
    const t = performance.now();
    const s = scheduleMatches(6, { double: true });
    expect(s).toHaveLength(30);
    expect(backToBack(s)).toBe(0);
    expect(performance.now() - t).toBeLessThan(2000);
  });
  it("is deterministic", () => {
    expect(scheduleMatches(5)).toEqual(scheduleMatches(5));
  });
});

describe("times", () => {
  const start = Date.UTC(2026, 11, 6, 10, 0);
  it("fits the matches into the tournament time when no length is set", () => {
    // 2 hours, 15 slots, 2 min break → (120 − 28) / 15 = 6.1 → 6
    expect(matchMinutes(DEFAULT_SCHEDULE, 15, start, start + 120 * 60000)).toBe(6);
    // 6 slots in 2 hours → 18
    expect(matchMinutes(DEFAULT_SCHEDULE, 6, start, start + 120 * 60000)).toBe(18);
    expect(matchMinutes(DEFAULT_SCHEDULE, 6, start, null)).toBe(12);
    expect(matchMinutes({ ...DEFAULT_SCHEDULE, matchMinutes: 10 }, 15, start, start)).toBe(10);
  });
  it("computes slot start times", () => {
    expect(slotStart(start, 2, 10, 2)).toBe(start + 24 * 60000);
  });
  it("reads stored settings safely", () => {
    expect(readScheduleSettings(null)).toEqual(DEFAULT_SCHEDULE);
    expect(readScheduleSettings({ schedule: { matchMinutes: 9, breakMinutes: 3, pitches: 2, double: true } })).toEqual({
      matchMinutes: 9, breakMinutes: 3, pitches: 2, double: true,
    });
    expect(readScheduleSettings({ schedule: { matchMinutes: 999, pitches: 7 } })).toEqual(DEFAULT_SCHEDULE);
  });
});
