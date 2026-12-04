import { describe, expect, it } from "vitest";
import { powerPer8, teamMorale, teamPower } from "./team";

describe("teamMorale", () => {
  it("is neutral (5.5) when nobody rated anybody", () => {
    expect(teamMorale([1, 2, 3], () => undefined)).toBe(5.5);
  });
  it("adds k = 6 neutral ratings to the given ones", () => {
    // 3 players, 6 ratings of 5: M = (30 + 18) / (6 + 6) = 4 → 1 + 9·3/4 = 7.75
    expect(teamMorale([1, 2, 3], () => 5)).toBe(7.75);
    // 6 ratings of 1: M = (6 + 18) / 12 = 2 → 3.25
    expect(teamMorale([1, 2, 3], () => 1)).toBe(3.25);
  });
  it("gets close to 10 when a whole team of 8 rates each other 5", () => {
    // 56 ratings: M = (280 + 18) / 62
    expect(teamMorale([1, 2, 3, 4, 5, 6, 7, 8], () => 5)).toBeCloseTo(1 + (9 * (298 / 62 - 1)) / 4);
    expect(teamMorale([1, 2, 3, 4, 5, 6, 7, 8], () => 5)!).toBeGreaterThan(9.5);
  });
  it("is the old average when k = 0", () => {
    expect(teamMorale([1, 2, 3], () => 5, 0)).toBe(10);
  });
  it("only counts ratings between team members", () => {
    const ratings = new Map([["1>2", 5], ["2>1", 5], ["1>9", 1], ["9>1", 1]]);
    const lookup = (a: number, b: number) => ratings.get(`${a}>${b}`);
    // given inside the team: 1>2=5, 2>1=5 → M = (10 + 18) / 8 = 3.5
    expect(teamMorale([1, 2], lookup)).toBe(6.625);
  });
  it("ignores missing ratings (only the k neutral ones count)", () => {
    // 1>2 = 5, 2>1 missing → M = (5 + 18) / 7
    expect(teamMorale([1, 2], (a) => (a === 1 ? 5 : undefined))).toBeCloseTo(1 + (9 * (23 / 7 - 1)) / 4);
  });
  it("is undefined for a single player", () => {
    expect(teamMorale([1], () => 5)).toBeUndefined();
  });
});

describe("teamPower", () => {
  it("weights scores ¾ and morale ¼", () => {
    // 8 players with 6.0, morale 10: 0.75·48 + 0.25·8·10 = 36 + 20
    expect(teamPower(Array(8).fill(6), 10)).toBe(56);
  });
  it("scales to 8 players", () => {
    expect(powerPer8(63, 9)).toBe(56);
  });
});
