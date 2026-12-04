import { describe, expect, it } from "vitest";
import {
  balance,
  evaluate,
  groupOf,
  mulberry32,
  pairKey,
  splitDistance,
  suggestTeams,
  type BalancePlayer,
} from "./balancer";
import type { Position } from "./positions";

const FIELD: Position[] = ["CB", "WING", "DMF", "AMF", "ST"];

/** Reproducible test squad: `gks` goalkeepers, the rest spread over field positions. */
function squad(n: number, gks: number, seed = 7, leads = 0): BalancePlayer[] {
  const rnd = mulberry32(seed);
  return Array.from({ length: n }, (_, i) => {
    const id = i + 1;
    if (i < gks) {
      const dual = i % 2 === 1;
      const positions: Position[] = dual ? ["GK", "CB"] : ["GK"];
      return {
        id,
        memberId: id,
        positions,
        scores: { GK: 4 + rnd() * 4, ...(dual ? { CB: 4 + rnd() * 3 } : {}) },
        isLead: i < leads,
      };
    }
    const p1 = FIELD[i % FIELD.length];
    const p2 = FIELD[(i + 2) % FIELD.length];
    return {
      id,
      memberId: id,
      positions: [p1, p2],
      scores: { [p1]: 4 + rnd() * 4, [p2]: 3.5 + rnd() * 4 },
      isLead: i < leads,
    };
  });
}

const allIds = (teams: { playerId: number }[][]) => teams.flat().map((a) => a.playerId).sort((a, b) => a - b);

describe("suggestTeams", () => {
  it("follows the plan's bands", () => {
    expect(suggestTeams(30)).toBe(4);
    expect(suggestTeams(37)).toBe(4);
    expect(suggestTeams(38)).toBe(5);
    expect(suggestTeams(45)).toBe(5);
    expect(suggestTeams(46)).toBe(6);
    expect(suggestTeams(54)).toBe(6);
    expect(suggestTeams(16)).toBe(2);
    expect(suggestTeams(24)).toBe(3);
  });
});

describe("splitDistance", () => {
  it("is 0 for the same split in another team order", () => {
    expect(splitDistance([[1, 2], [3, 4]], [[4, 3], [2, 1]])).toBe(0);
  });
  it("counts players who change team", () => {
    expect(splitDistance([[1, 2, 3], [4, 5, 6]], [[1, 2, 4], [3, 5, 6]])).toBe(2);
  });
});

describe("evaluate", () => {
  it("uses the score of the assigned position and morale among teammates", () => {
    const players: BalancePlayer[] = [
      { id: 1, memberId: 10, positions: ["ST", "CB"], scores: { ST: 8, CB: 4 }, isLead: true },
      { id: 2, memberId: 20, positions: ["GK"], scores: { GK: 6 }, isLead: false },
    ];
    const { stats } = evaluate(players, [[{ playerId: 1, position: "CB" }, { playerId: 2, position: "GK" }]], {
      social: () => 5,
    });
    expect(stats[0].avgTotal).toBe(5);
    expect(stats[0].morale).toBe(10);
    // ¾·(4+6) + ¼·2·10
    expect(stats[0].power).toBeCloseTo(12.5);
    expect(stats[0].groups.GK).toBe(1);
    expect(stats[0].groups.DEF).toBe(1);
    expect(stats[0].leads).toBe(1);
  });
  it("treats guests as neutral (3) in morale", () => {
    const players: BalancePlayer[] = [
      { id: 1, memberId: 1, positions: ["ST"], scores: { ST: 6 }, isLead: false },
      { id: 2, memberId: null, positions: ["CB"], scores: { CB: 6 }, isLead: false },
    ];
    const { stats } = evaluate(players, [[{ playerId: 1, position: "ST" }, { playerId: 2, position: "CB" }]], {
      social: () => 5,
    });
    expect(stats[0].morale).toBe(5.5);
  });
  it("falls back to the best known score, then 5", () => {
    const players: BalancePlayer[] = [
      { id: 1, memberId: 1, positions: ["ST", "AMF"], scores: { ST: 7 }, isLead: false },
      { id: 2, memberId: 2, positions: ["CB"], scores: {}, isLead: false },
    ];
    const { stats } = evaluate(players, [[{ playerId: 1, position: "AMF" }, { playerId: 2, position: "CB" }]]);
    expect(stats[0].avgTotal).toBe(6);
  });
});

describe("balance", () => {
  for (const [n, gks] of [
    [30, 4],
    [40, 5],
    [48, 6],
  ] as const) {
    it(`splits ${n} players into ${suggestTeams(n)} even teams with one GK each`, () => {
      const players = squad(n, gks);
      const k = suggestTeams(n);
      const [best] = balance(players, k, { seed: 1 });
      expect(best.teams).toHaveLength(k);
      expect(allIds(best.teams)).toEqual(players.map((p) => p.id));
      const sizes = best.teams.map((t) => t.length);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
      for (const s of best.stats) expect(s.groups.GK).toBe(1);
      const p8 = best.stats.map((s) => s.powerPer8);
      expect(Math.max(...p8) - Math.min(...p8)).toBeLessThan(1.5);
      // every assigned position is one of the player's positions
      const byId = new Map(players.map((p) => [p.id, p]));
      for (const a of best.teams.flat()) expect(byId.get(a.playerId)!.positions).toContain(a.position);
    });
  }

  it("is reproducible with the same seed", () => {
    const players = squad(40, 5);
    expect(balance(players, 5, { seed: 42 })).toEqual(balance(players, 5, { seed: 42 }));
  });

  it("returns 3 distinct proposals, best first", () => {
    const res = balance(squad(40, 5), 5, { seed: 3 });
    expect(res).toHaveLength(3);
    expect(res[0].cost).toBeLessThanOrEqual(res[1].cost);
    expect(res[1].cost).toBeLessThanOrEqual(res[2].cost);
    const ids = (p: (typeof res)[number]) => p.teams.map((t) => t.map((a) => a.playerId));
    expect(splitDistance(ids(res[0]), ids(res[1]))).toBeGreaterThanOrEqual(3);
    expect(splitDistance(ids(res[0]), ids(res[2]))).toBeGreaterThanOrEqual(3);
  });

  it("with fewer goalkeepers than teams, no team gets two", () => {
    const [best] = balance(squad(40, 3), 5, { seed: 5 });
    const gks = best.stats.map((s) => s.groups.GK).sort();
    expect(gks).toEqual([0, 0, 1, 1, 1]);
  });

  it("spreads LEADs so every team has one when possible", () => {
    const [best] = balance(squad(32, 4, 11, 8), 4, { seed: 2 });
    for (const s of best.stats) expect(s.leads).toBeGreaterThanOrEqual(1);
  });

  it("spreads players who dislike each other, so no team's morale collapses", () => {
    const players = squad(32, 4, 13);
    // Players 5..12 (field) all rate each other 1; everyone else neutral.
    const bad = (id: number) => id >= 5 && id <= 12;
    const social = (a: number, b: number) => (bad(a) && bad(b) ? 1 : undefined);
    const [best] = balance(players, 4, { seed: 4, social });
    for (const t of best.teams) expect(t.filter((a) => bad(a.playerId)).length).toBeLessThanOrEqual(3);
    const morale = best.stats.map((s) => s.morale!);
    expect(Math.max(...morale) - Math.min(...morale)).toBeLessThan(0.8);
  });

  it("avoids last week's teammates when δ is high", () => {
    const players = squad(32, 4, 17);
    const lastWeek = new Set<string>();
    const old = [[1, 5, 9, 13, 17, 21, 25, 29]];
    for (const t of old) for (const a of t) for (const b of t) if (a < b) lastWeek.add(pairKey(a, b));
    const [best] = balance(players, 4, { seed: 6, lastWeekPairs: lastWeek, weights: { delta: 5 } });
    const teamOf = new Map(best.teams.flatMap((t, i) => t.map((a) => [a.playerId, i] as const)));
    const together = new Set(old[0].map((id) => teamOf.get(id)));
    expect(together.size).toBeGreaterThanOrEqual(3);
  });

  it("keeps play-together groups in one team and counts them as rating each other 5", () => {
    const players = squad(40, 5, 21);
    const groups = [[6, 11, 16], [7, 22], [30, 31, 32, 33]];
    const pairs = new Set<string>();
    for (const g of groups) for (const a of g) for (const b of g) if (a < b) pairs.add(pairKey(a, b));
    const [best] = balance(players, 5, { seed: 8, togetherPairs: pairs });
    const teamOf = new Map(best.teams.flatMap((t, i) => t.map((a) => [a.playerId, i] as const)));
    for (const g of groups) expect(new Set(g.map((id) => teamOf.get(id))).size).toBe(1);
    const p8 = best.stats.map((s) => s.powerPer8);
    expect(Math.max(...p8) - Math.min(...p8)).toBeLessThan(1.5);
    // morale: a team of 8 with one together pair (both directions 5 instead of 3) is above neutral
    const one: BalancePlayer[] = [1, 2, 3, 4].map((id) => ({ id, memberId: null, positions: ["ST"], scores: { ST: 6 }, isLead: false }));
    const ev = evaluate(one, [one.map((p) => ({ playerId: p.id, position: "ST" as const }))], { togetherPairs: new Set(["1-2"]) });
    // 12 ordered pairs, 2 of them 5 → mean 3 + 4/12 → 1 + 9·(2+1/3)/4
    expect(ev.stats[0].morale).toBeCloseTo(1 + (9 * (2 + 1 / 3)) / 4);
  });

  it("keeps a group with two goalkeepers together when there is a spare keeper", () => {
    // 6 GK-capable players for 5 teams. Without a spare, a team without GK (γ) costs more than splitting.
    const players = squad(40, 6, 23);
    // player 1 is GK-only, player 2 is GK/CB: both would be keepers without the wish
    const pairs = new Set([pairKey(1, 2), pairKey(1, 20), pairKey(2, 20)]);
    for (const seed of [1, 2, 3]) {
      const [best] = balance(players, 5, { seed, togetherPairs: pairs });
      const teamOf = new Map(best.teams.flatMap((t, i) => t.map((a) => [a.playerId, i] as const)));
      expect(new Set([1, 2, 20].map((id) => teamOf.get(id))).size).toBe(1);
    }
  });

  it("runs fast enough for 50 players", () => {
    const players = squad(50, 6);
    const t = performance.now();
    balance(players, 6, { seed: 9 });
    expect(performance.now() - t).toBeLessThan(2000);
  });

  it("groups positions as in the plan", () => {
    expect(groupOf("WING")).toBe("WIDE");
    expect(groupOf("DMF")).toBe("MID");
    expect(groupOf("AMF")).toBe("MID");
  });
});
