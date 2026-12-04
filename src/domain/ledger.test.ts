import { describe, expect, it } from "vitest";
import { closingRows, leaderboard, pointsRule, reversalRows } from "./ledger";

describe("ledger", () => {
  it("gives +2 to winners and +1 to runners-up, skipping guests", () => {
    expect(closingRows([1, 2, null], [3, null])).toEqual([
      { memberId: 1, points: 2, reason: "WIN" },
      { memberId: 2, points: 2, reason: "WIN" },
      { memberId: 3, points: 1, reason: "RUNNER_UP" },
    ]);
  });
  it("gives only the winners +1 with 3 teams or fewer", () => {
    expect(pointsRule(3)).toEqual({ win: 1, runnerUp: 0 });
    expect(pointsRule(2)).toEqual({ win: 1, runnerUp: 0 });
    expect(pointsRule(4)).toEqual({ win: 2, runnerUp: 1 });
    expect(closingRows([1, 2], [3], pointsRule(3))).toEqual([
      { memberId: 1, points: 1, reason: "WIN" },
      { memberId: 2, points: 1, reason: "WIN" },
    ]);
  });
  it("reverses a tournament's points", () => {
    const ledger = [
      { memberId: 1, tournamentId: 7, points: 2 },
      { memberId: 3, tournamentId: 7, points: 1 },
      { memberId: 1, tournamentId: 6, points: 2 },
    ];
    expect(reversalRows(ledger, 7)).toEqual([
      { memberId: 1, points: -2, reason: "REVERSAL" },
      { memberId: 3, points: -1, reason: "REVERSAL" },
    ]);
    // after a reversal there is nothing left to reverse
    expect(reversalRows([...ledger, { memberId: 1, tournamentId: 7, points: -2 }, { memberId: 3, tournamentId: 7, points: -1 }], 7)).toEqual([]);
  });
});

describe("leaderboard", () => {
  it("sums points and breaks ties by wins, runner-up places, then tournaments played", () => {
    const ledger = [
      // A: 2 wins = 4; B: 1 win + 2 runner-up = 4; C: 1 win + 2 runner-up = 4, played more; D: 0
      { memberId: 1, tournamentId: 1, points: 2 },
      { memberId: 1, tournamentId: 2, points: 2 },
      { memberId: 2, tournamentId: 1, points: 1 },
      { memberId: 2, tournamentId: 2, points: 1 },
      { memberId: 2, tournamentId: 3, points: 2 },
      { memberId: 3, tournamentId: 1, points: 1 },
      { memberId: 3, tournamentId: 2, points: 1 },
      { memberId: 3, tournamentId: 4, points: 2 },
    ];
    const played = [1, 2, 3, 4].flatMap((t) => [1, 2, 3, 4].map((m) => ({ memberId: m, tournamentId: t })));
    played.push({ memberId: 3, tournamentId: 4 }); // duplicate is ignored
    const rows = leaderboard(ledger, played.filter((p) => !(p.memberId === 2 && p.tournamentId === 4)));
    expect(rows.map((r) => [r.memberId, r.points, r.wins, r.runnerUps, r.played, r.rank])).toEqual([
      [1, 4, 2, 0, 4, 1],
      [3, 4, 1, 2, 4, 2],
      [2, 4, 1, 2, 3, 3],
      [4, 0, 0, 0, 4, 4],
    ]);
  });
  it("ignores reversed tournaments and shares ranks", () => {
    const rows = leaderboard(
      [
        { memberId: 1, tournamentId: 1, points: 2 },
        { memberId: 1, tournamentId: 1, points: -2 },
        { memberId: 2, tournamentId: 2, points: 1 },
        { memberId: 3, tournamentId: 2, points: 1 },
      ],
      [],
    );
    expect(rows.map((r) => [r.memberId, r.points, r.wins, r.rank])).toEqual([[2, 1, 0, 1], [3, 1, 0, 1], [1, 0, 0, 3]]);
  });
  it("counts a +1 win of a 3-team tournament as a win, using the reason", () => {
    const rows = leaderboard(
      [
        { memberId: 1, tournamentId: 1, points: 1, reason: "WIN" },
        { memberId: 2, tournamentId: 2, points: 1, reason: "RUNNER_UP" },
        // closed, reopened, closed again as runner-up
        { memberId: 3, tournamentId: 3, points: 2, reason: "WIN" },
        { memberId: 3, tournamentId: 3, points: -2, reason: "REVERSAL" },
        { memberId: 3, tournamentId: 3, points: 1, reason: "RUNNER_UP" },
      ],
      [],
    );
    expect(rows.map((r) => [r.memberId, r.points, r.wins, r.runnerUps, r.rank])).toEqual([
      [1, 1, 1, 0, 1],
      [2, 1, 0, 1, 2],
      [3, 1, 0, 1, 2],
    ]);
  });
});
