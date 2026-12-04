import { describe, expect, it } from "vitest";
import {
  changeTemplate,
  moveInLineup,
  fit,
  pitchIds,
  placed,
  proposeLineup,
  reconcile,
  TEMPLATES,
  validLineup,
  type LineupPlayer,
} from "./formation";
import type { Position } from "./positions";

const pl = (id: number, position: Position, other?: Position, score = 6): LineupPlayer => ({
  id,
  position,
  positions: other ? [position, other] : [position],
  score,
});

describe("templates", () => {
  for (const [id, slots] of Object.entries(TEMPLATES)) {
    it(`${id} has one GK and 7 field slots inside the pitch`, () => {
      expect(slots).toHaveLength(8);
      expect(slots.filter((s) => s.label === "GK")).toHaveLength(1);
      for (const s of slots) {
        expect(s.x).toBeGreaterThan(0);
        expect(s.x).toBeLessThan(1);
        expect(s.y).toBeGreaterThan(0);
        expect(s.y).toBeLessThan(1);
      }
      // the outfield shape adds up to the name (2-3-2 → 7)
      expect(id.split("-").reduce((a, b) => a + Number(b), 0)).toBe(7);
    });
  }
});

describe("fit", () => {
  it("never puts a field player in goal or a pure keeper in the field", () => {
    const gk = TEMPLATES["3-3-1"][0];
    const cb = TEMPLATES["3-3-1"][1];
    expect(fit(gk, pl(1, "CB"))).toBeLessThan(0);
    expect(fit(cb, pl(2, "GK"))).toBeLessThan(0);
    expect(fit(gk, pl(3, "CB", "GK"))).toBeGreaterThan(0);
    expect(fit(gk, pl(4, "GK"))).toBeGreaterThan(fit(gk, pl(3, "CB", "GK")));
  });
});

describe("proposeLineup", () => {
  it("picks 3-3-1 for three CBs, two wingers, a DMF and a striker", () => {
    const team = [pl(1, "GK"), pl(2, "CB"), pl(3, "CB"), pl(4, "CB"), pl(5, "WING"), pl(6, "WING"), pl(7, "DMF"), pl(8, "ST")];
    const l = proposeLineup(team);
    expect(l.template).toBe("3-3-1");
    expect(l.slots[0]).toBe(1);
    expect(l.bench).toEqual([]);
    const slots = TEMPLATES["3-3-1"];
    l.slots.forEach((id, i) => expect(slots[i].accepts).toContain(team.find((p) => p.id === id)!.position));
  });
  it("picks 3-2-2 for two strikers and two central midfielders", () => {
    const team = [pl(1, "GK"), pl(2, "CB"), pl(3, "CB"), pl(4, "CB"), pl(5, "DMF"), pl(6, "AMF"), pl(7, "ST"), pl(8, "ST")];
    expect(proposeLineup(team).template).toBe("3-2-2");
  });
  it("picks 2-3-2 with two CBs, wings and two strikers", () => {
    const team = [pl(1, "GK"), pl(2, "CB"), pl(3, "CB"), pl(4, "WING"), pl(5, "DMF"), pl(6, "WING"), pl(7, "ST"), pl(8, "ST")];
    expect(proposeLineup(team).template).toBe("2-3-2");
  });
  it("picks 2-4-1 for two CBs, two wingers, two central midfielders and one striker", () => {
    const team = [pl(1, "GK"), pl(2, "CB"), pl(3, "CB"), pl(4, "WING"), pl(5, "DMF"), pl(6, "AMF"), pl(7, "WING"), pl(8, "ST")];
    expect(proposeLineup(team).template).toBe("2-4-1");
  });
  it("picks 4-2-1 for four defenders", () => {
    const team = [pl(1, "GK"), pl(2, "CB"), pl(3, "CB"), pl(4, "CB"), pl(5, "CB"), pl(6, "DMF"), pl(7, "AMF"), pl(8, "ST")];
    expect(proposeLineup(team).template).toBe("4-2-1");
  });
  it("puts the 9th player on the bench (the one who fits worst, then the weakest)", () => {
    const team = [pl(1, "GK"), pl(2, "CB"), pl(3, "CB"), pl(4, "CB"), pl(5, "WING"), pl(6, "WING"), pl(7, "DMF"), pl(8, "ST"), pl(9, "ST", undefined, 4)];
    const l = proposeLineup(team);
    expect(l.bench).toEqual([9]);
    expect(validLineup(l, team.map((p) => p.id))).toBe(true);
  });
  it("leaves a slot empty for a team of 7 and keeps the goalkeeper in goal", () => {
    const team = [pl(1, "GK"), pl(2, "CB"), pl(3, "CB"), pl(4, "WING"), pl(5, "DMF"), pl(6, "AMF"), pl(7, "ST")];
    const l = proposeLineup(team);
    expect(l.slots[0]).toBe(1);
    expect(l.slots.filter((s) => s === null)).toHaveLength(1);
    expect(pitchIds(l)).toHaveLength(7);
  });
  it("puts a CB who can keep in goal when there is no goalkeeper", () => {
    const team = [pl(1, "CB", "GK"), pl(2, "CB"), pl(3, "CB"), pl(4, "CB"), pl(5, "WING"), pl(6, "WING"), pl(7, "DMF"), pl(8, "ST")];
    expect(proposeLineup(team).slots[0]).toBe(1);
  });
});

describe("changeTemplate", () => {
  const team = [pl(1, "GK"), pl(2, "CB"), pl(3, "CB"), pl(4, "CB"), pl(5, "WING"), pl(6, "WING"), pl(7, "DMF"), pl(8, "ST"), pl(9, "AMF")];
  const ids = team.map((p) => p.id);
  it("keeps the same players on the pitch", () => {
    const l = proposeLineup(team);
    const m = changeTemplate(l, "3-1-2-1", team);
    expect(new Set(pitchIds(m))).toEqual(new Set(pitchIds(l)));
    expect(m.bench).toEqual(l.bench);
    expect(validLineup(m, ids)).toBe(true);
  });
  it("converts to custom with the template coordinates and back", () => {
    const l = proposeLineup(team);
    const c = changeTemplate(l, "custom", team);
    expect(c.free).toEqual(placed(l).map(({ id, x, y }) => ({ id, x, y })));
    expect(validLineup(c, ids)).toBe(true);
    const back = changeTemplate(c, "3-3-1", team);
    expect(validLineup(back, ids)).toBe(true);
    expect(new Set(pitchIds(back))).toEqual(new Set(pitchIds(l)));
  });
  it("fills empty slots from the bench", () => {
    const l = { template: "3-3-1" as const, slots: [1, 2, 3, 4, 5, 6, 7, null], free: [], bench: [8, 9] };
    const m = changeTemplate(l, "3-2-2", team);
    expect(pitchIds(m)).toHaveLength(8);
    expect(validLineup(m, ids)).toBe(true);
  });
});

describe("validLineup / reconcile", () => {
  const ids = [1, 2, 3];
  it("rejects duplicates, missing players, strangers and bad coordinates", () => {
    const base = { template: "custom" as const, slots: [], free: [{ id: 1, x: 0.5, y: 0.9 }], bench: [2, 3] };
    expect(validLineup(base, ids)).toBe(true);
    expect(validLineup({ ...base, bench: [2, 2] }, ids)).toBe(false);
    expect(validLineup({ ...base, bench: [2] }, ids)).toBe(false);
    expect(validLineup({ ...base, bench: [2, 3, 4] }, ids)).toBe(false);
    expect(validLineup({ ...base, free: [{ id: 1, x: 1.5, y: 0 }] }, ids)).toBe(false);
    expect(validLineup({ template: "3-3-1", slots: [1, 2], free: [], bench: [3] }, ids)).toBe(false);
  });
  it("drops players who left and benches new ones", () => {
    const l = { template: "3-3-1" as const, slots: [1, 2, 9, null, null, null, null, null], free: [], bench: [3] };
    const r = reconcile(l, [1, 2, 3, 4])!;
    expect(r.slots.slice(0, 3)).toEqual([1, 2, null]);
    expect(r.bench).toEqual([3, 4]);
    expect(validLineup(r, [1, 2, 3, 4])).toBe(true);
    expect(reconcile(null, [1])).toBeNull();
  });
});

describe("moveInLineup", () => {
  const ids = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const l = { template: "3-3-1" as const, slots: [1, 2, 3, 4, 5, 6, 7, 8], free: [], bench: [9] };
  it("swaps two players on the pitch", () => {
    const m = moveInLineup(l, 2, { kind: "slot", i: 7 })!;
    expect(m.slots[1]).toBe(8);
    expect(m.slots[7]).toBe(2);
    expect(validLineup(m, ids)).toBe(true);
  });
  it("swaps a bench player with a pitch player", () => {
    const m = moveInLineup(l, 9, { kind: "player", id: 8 })!;
    expect(m.slots[7]).toBe(9);
    expect(m.bench).toEqual([8]);
  });
  it("moves a player to the bench and into an empty slot", () => {
    const m = moveInLineup(l, 8, { kind: "bench" })!;
    expect(m.slots[7]).toBeNull();
    expect(m.bench).toEqual([9, 8]);
    const back = moveInLineup(m, 9, { kind: "slot", i: 7 })!;
    expect(back.slots[7]).toBe(9);
    expect(back.bench).toEqual([8]);
    expect(validLineup(back, ids)).toBe(true);
  });
  it("places players freely in custom mode, at most 8 on the pitch", () => {
    const c = changeTemplate(l, "custom", []);
    const m = moveInLineup(c, 3, { kind: "pitch", x: 0.123456, y: 2 })!;
    expect(m.free.find((f) => f.id === 3)).toEqual({ id: 3, x: 0.123, y: 0.95 });
    expect(moveInLineup(c, 9, { kind: "pitch", x: 0.5, y: 0.5 })).toBeNull();
    const out = moveInLineup(c, 1, { kind: "bench" })!;
    const inn = moveInLineup(out, 9, { kind: "pitch", x: 0.5, y: 0.9 })!;
    expect(validLineup(inn, ids)).toBe(true);
    expect(inn.bench).toEqual([1]);
  });
  it("ignores moves that change nothing", () => {
    expect(moveInLineup(l, 9, { kind: "bench" })).toBeNull();
    expect(moveInLineup(l, 1, { kind: "player", id: 1 })).toBeNull();
  });
});
