import { describe, expect, it } from "vitest";
import { playerLines } from "./strength";

describe("playerLines", () => {
  const field = { skill: 4, speed: 3, physical: 5, stamina: 3, defAware: 5, offAware: 2 };
  it("weights defensive and offensive attributes of field players", () => {
    // def5 = .5·5 + .25·5 + .15·3 + .1·3 = 4.5 → 1 + 9·3.5/4 = 8.875
    // off5 = .45·2 + .35·4 + .2·3 = 2.9 → 5.275
    const l = playerLines(field, "CB")!;
    expect(l.def).toBeCloseTo(8.875);
    expect(l.off).toBeCloseTo(5.275);
  });
  it("uses goalkeeping attributes for GK", () => {
    const l = playerLines({ gkSkill: 5, defMgmt: 5, footSkill: 1 }, "GK")!;
    expect(l.def).toBe(10);
    expect(l.off).toBe(1);
  });
  it("is undefined when attributes are missing", () => {
    expect(playerLines({ skill: 3 }, "ST")).toBeUndefined();
    expect(playerLines(undefined, "ST")).toBeUndefined();
  });
});
