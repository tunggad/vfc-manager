import { describe, expect, it } from "vitest";
import { ALL_ATTRS, FIELD_ATTRS, GK_ATTRS, POSITIONS, requiredSets, type Attr } from "./positions";
import {
  DEFAULT_WEIGHTS,
  effectiveValue,
  playerScores,
  tierOf,
  totalScore,
  type AttrValues,
} from "./scoring";

const all = (v: number, attrs: readonly Attr[] = ALL_ATTRS): AttrValues =>
  Object.fromEntries(attrs.map((a) => [a, v]));

describe("weights", () => {
  it.each(POSITIONS)("%s sums to 1", (p) => {
    const sum = Object.values(DEFAULT_WEIGHTS[p]).reduce((s, w) => s + w!, 0);
    expect(sum).toBeCloseTo(1, 10);
  });
  it("GK uses only goalkeeping attributes", () => {
    expect(Object.keys(DEFAULT_WEIGHTS.GK).sort()).toEqual([...GK_ATTRS].sort());
  });
  it("GK skill is the most important GK attribute", () => {
    const gk = DEFAULT_WEIGHTS.GK;
    expect(Math.max(...Object.values(gk).map(Number))).toBe(gk.gkSkill);
  });
});

describe("totalScore", () => {
  it("maps 1→1 and 5→10 for every position", () => {
    for (const p of POSITIONS) {
      expect(totalScore(all(1), p)).toBe(1);
      expect(totalScore(all(5), p)).toBe(10);
      expect(totalScore(all(3), p)).toBe(5.5);
    }
  });
  it("weights by position: a pure defender scores higher as CB than as ST", () => {
    const defender = { ...all(2, FIELD_ATTRS), defAware: 5, physical: 4 };
    expect(totalScore(defender, "CB")!).toBeGreaterThan(totalScore(defender, "ST")!);
  });
  it("is undefined while an attribute is missing", () => {
    expect(totalScore(all(3, FIELD_ATTRS), "GK")).toBeUndefined();
    expect(totalScore(all(3, GK_ATTRS), "CB")).toBeUndefined();
  });
});

describe("effectiveValue", () => {
  it("counts the self rating twice", () => {
    expect(effectiveValue(5, [2])).toBe(4); // (2·5 + 2) / 3
  });
  it("uses only self when there are no peers", () => {
    expect(effectiveValue(4, [])).toBe(4);
  });
  it("drops the highest and lowest peer rating from 5 ratings", () => {
    expect(effectiveValue(3, [1, 3, 3, 3, 5])).toBe(3);
    expect(effectiveValue(undefined, [1, 2, 2, 2, 5])).toBe(2);
  });
  it("is undefined without any rating", () => {
    expect(effectiveValue(undefined, [])).toBeUndefined();
  });
});

describe("playerScores", () => {
  it("uses the GK set for GK and the FIELD set for the field position", () => {
    const scores = playerScores(["GK", "CB"], {
      GK: { self: { gkSkill: 5, footSkill: 5, defMgmt: 1 }, peers: [] }, // 1 + 9·(4.0−1)/4 = 7.75
      FIELD: { self: all(3, FIELD_ATTRS), peers: [] },
    });
    expect(scores[0]).toMatchObject({ position: "GK", total: 7.8, provisional: true });
    expect(scores[1]).toMatchObject({ position: "CB", total: 5.5 });
  });
  it("is provisional below 3 peer ratings", () => {
    const peers = [all(3), all(3), all(3)];
    expect(playerScores(["ST"], { FIELD: { peers } })[0].provisional).toBe(false);
    expect(playerScores(["ST"], { FIELD: { peers: peers.slice(1) } })[0].provisional).toBe(true);
  });
});

describe("helpers", () => {
  it("requiredSets", () => {
    expect(requiredSets(["GK"])).toEqual(["GK"]);
    expect(requiredSets(["ST", "AMF"])).toEqual(["FIELD"]);
    expect(requiredSets(["CB", "GK"])).toEqual(["FIELD", "GK"]);
  });
  it("tiers", () => {
    expect([undefined, 4.9, 5, 7, 8.5].map(tierOf)).toEqual(["none", "bronze", "silver", "gold", "legend"]);
  });
});
