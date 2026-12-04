import { describe, expect, it } from "vitest";
import { allPlayed, checkPodium, finalRanks, standings, type MatchResult } from "./standings";

const m = (home: number, away: number, hg: number | null, ag: number | null): MatchResult => ({ home, away, homeGoals: hg, awayGoals: ag });

describe("standings", () => {
  it("counts 3/1/0 and orders by points", () => {
    const rows = standings([1, 2, 3], [m(1, 2, 2, 0), m(2, 3, 1, 1), m(1, 3, 0, 1)]);
    expect(rows.map((r) => [r.team, r.points, r.rank])).toEqual([[3, 4, 1], [1, 3, 2], [2, 1, 3]]);
    expect(rows[0]).toMatchObject({ played: 2, won: 1, drawn: 1, lost: 0, goalsFor: 2, goalsAgainst: 1, goalDiff: 1 });
  });
  it("ignores matches without a result", () => {
    const rows = standings([1, 2], [m(1, 2, null, null)]);
    expect(rows.every((r) => r.played === 0 && r.rank === 1)).toBe(true);
  });
  it("breaks ties by goal difference, then goals scored", () => {
    // 1, 2 and 3 all win once and lose once; 4 loses all
    const rows = standings([1, 2, 3, 4], [m(1, 2, 1, 0), m(2, 3, 1, 0), m(3, 1, 1, 0), m(1, 4, 5, 0), m(2, 4, 3, 0), m(3, 4, 3, 1)]);
    // points 6 each for 1,2,3; GD: 1 → +5, 2 → +3, 3 → +2
    expect(rows.map((r) => r.team)).toEqual([1, 2, 3, 4]);
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 3, 4]);
    const rows2 = standings([1, 2, 3, 4], [m(1, 2, 1, 0), m(2, 3, 1, 0), m(3, 1, 1, 0), m(1, 4, 3, 1), m(2, 4, 2, 0), m(3, 4, 4, 2)]);
    // GD all +2 for teams 1,2,3 except: 1 → 1-1+2 = +2, 2 → -1+1+2 = +2, 3 → -1+1+2 = +2; goals: 1 → 4, 2 → 3, 3 → 5
    expect(rows2.map((r) => r.team)).toEqual([3, 1, 2, 4]);
  });
  it("uses head-to-head when points, goal difference and goals are equal", () => {
    // 1 and 2 equal overall, 1 beat 2
    const rows = standings([1, 2, 3], [m(1, 2, 1, 0), m(3, 1, 1, 0), m(2, 3, 1, 0)]);
    // all 3 pts, GD 0, GF 1 → mini-league is the whole table, still a circle → all share rank 1
    expect(rows.every((r) => r.rank === 1)).toBe(true);
    const rows2 = standings([1, 2, 3, 4], [m(1, 2, 2, 1), m(1, 3, 0, 1), m(2, 3, 1, 0), m(1, 4, 0, 0), m(2, 4, 1, 1), m(3, 4, 0, 0)]);
    // 1: W D L 2-2 4p; 2: L W D 3-3 4p → GD equal 0, GF 2 vs 3 → 2 ahead
    expect(rows2.find((r) => r.team === 2)!.rank).toBeLessThan(rows2.find((r) => r.team === 1)!.rank);
    const rows3 = standings([1, 2, 3], [m(1, 2, 1, 0), m(1, 3, 0, 1), m(2, 3, 1, 0)]);
    // 1: 3p 1-1; 2: 3p 1-1; 3: 3p 1-1 → all equal, circle → shared
    expect(new Set(rows3.map((r) => r.rank))).toEqual(new Set([1]));
  });
  it("separates two teams by their direct match", () => {
    // 1 and 2: each 1 win 1 loss, same goals; 1 beat 2
    const rows = standings([1, 2, 3, 4], [m(1, 2, 1, 0), m(1, 3, 0, 1), m(2, 4, 1, 0), m(3, 4, 0, 0)]);
    // 1: 3p 1-1; 2: 3p 1-1; direct: 1 beat 2
    const r1 = rows.find((r) => r.team === 1)!;
    const r2 = rows.find((r) => r.team === 2)!;
    expect(r1.points).toBe(r2.points);
    expect(r1.rank).toBeLessThan(r2.rank);
  });
});

describe("podium", () => {
  const rows = standings([1, 2, 3], [m(1, 2, 1, 1), m(1, 3, 2, 0), m(2, 3, 2, 0)]); // 1 and 2 equal
  it("needs a decision and a note when 1st is tied", () => {
    expect(checkPodium(rows, 1, 2)).toEqual({ ok: true, needsNote: true });
    expect(checkPodium(rows, 2, 1)).toEqual({ ok: true, needsNote: true });
    expect(checkPodium(rows, 1, 3).ok).toBe(false);
    expect(checkPodium(rows, 3, 1).ok).toBe(false);
  });
  it("needs no note when the table decides", () => {
    const clear = standings([1, 2, 3], [m(1, 2, 1, 0), m(1, 3, 1, 0), m(2, 3, 1, 0)]);
    expect(checkPodium(clear, 1, 2)).toEqual({ ok: true, needsNote: false });
    expect(checkPodium(clear, 2, 1).ok).toBe(false);
  });
  it("needs a note when 2nd is tied", () => {
    const tie2 = standings([1, 2, 3], [m(1, 2, 1, 0), m(1, 3, 1, 0), m(2, 3, 0, 0)]);
    expect(checkPodium(tie2, 1, 3)).toEqual({ ok: true, needsNote: true });
  });
  it("places the rest from 3rd on", () => {
    const three = standings([1, 2, 3], [m(1, 2, 0, 0), m(1, 3, 0, 0), m(2, 3, 0, 0)]);
    expect([...finalRanks(three, 2, 3)]).toEqual(expect.arrayContaining([[2, 1], [3, 2], [1, 3]]));
  });
  it("knows when all results are in", () => {
    expect(allPlayed([m(1, 2, 1, 0)])).toBe(true);
    expect(allPlayed([m(1, 2, 1, null)])).toBe(false);
    expect(allPlayed([])).toBe(false);
  });
});
