import { describe, expect, it } from "vitest";
import { groupLabels, leaveGroup, mergeGroups, togetherPairs } from "./together";

const e = (id: number, group: number | null = null) => ({ id, group });

describe("mergeGroups", () => {
  it("starts a group named after the anchor", () => {
    expect(mergeGroups([e(1), e(2)], 1, 2)).toEqual({ group: 1, ids: [1, 2] });
  });
  it("joins the target into the anchor's group", () => {
    expect(mergeGroups([e(1, 5), e(5, 5), e(3)], 1, 3)).toEqual({ group: 5, ids: [1, 5, 3] });
  });
  it("joins the anchor into the target's group", () => {
    expect(mergeGroups([e(1), e(2, 2), e(4, 2)], 1, 2)).toEqual({ group: 2, ids: [1, 2, 4] });
  });
  it("merges two groups", () => {
    expect(mergeGroups([e(1, 1), e(2, 1), e(3, 3), e(4, 3)], 2, 4)).toEqual({ group: 1, ids: [1, 2, 3, 4] });
  });
  it("refuses groups over the limit and no-ops", () => {
    expect(mergeGroups([e(1, 1), e(2, 1), e(3, 1), e(4, 4), e(5, 4)], 1, 4)).toEqual({ error: "groupTooBig" });
    expect(mergeGroups([e(1, 1), e(2, 1)], 1, 2)).toEqual({ error: "groupSame" });
    expect(mergeGroups([e(1)], 1, 1)).toEqual({ error: "groupSame" });
  });
});

describe("leaveGroup", () => {
  it("dissolves a group of two", () => {
    expect(leaveGroup([e(1, 1), e(2, 1)], 2).sort()).toEqual([1, 2]);
  });
  it("only removes the leaver from a bigger group", () => {
    expect(leaveGroup([e(1, 1), e(2, 1), e(3, 1)], 1)).toEqual([1]);
  });
  it("does nothing outside a group", () => {
    expect(leaveGroup([e(1)], 1)).toEqual([]);
  });
});

describe("labels and pairs", () => {
  it("labels groups A, B… by group id", () => {
    const m = groupLabels([e(1, 9), e(2, 3), e(3, 9), e(4)]);
    expect(m.get(3)).toEqual({ label: "A", color: 0 });
    expect(m.get(9)).toEqual({ label: "B", color: 1 });
  });
  it("lists pairs inside groups", () => {
    expect([...togetherPairs([e(1, 1), e(2, 1), e(3, 1), e(4)])].sort()).toEqual(["1-2", "1-3", "2-3"]);
  });
});
