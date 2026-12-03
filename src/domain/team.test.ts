import { describe, expect, it } from "vitest";
import { powerPer8, teamMorale, teamPower } from "./team";

describe("teamMorale", () => {
  it("is neutral (5.5) when nobody rated anybody", () => {
    expect(teamMorale([1, 2, 3], () => undefined)).toBe(5.5);
  });
  it("is 10 when everybody gave 5 and 1 when everybody gave 1", () => {
    expect(teamMorale([1, 2, 3], () => 5)).toBe(10);
    expect(teamMorale([1, 2, 3], () => 1)).toBe(1);
  });
  it("only counts ratings between team members", () => {
    const ratings = new Map([["1>2", 5], ["2>1", 5], ["1>9", 1], ["9>1", 1]]);
    const lookup = (a: number, b: number) => ratings.get(`${a}>${b}`);
    // pairs: 1>2=5, 2>1=5 → m=5
    expect(teamMorale([1, 2], lookup)).toBe(10);
  });
  it("fills missing pairs with 3", () => {
    // 2 players: 1>2 = 5, 2>1 missing (3) → m = 4 → 1 + 9·3/4 = 7.75
    expect(teamMorale([1, 2], (a) => (a === 1 ? 5 : undefined))).toBe(7.75);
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
