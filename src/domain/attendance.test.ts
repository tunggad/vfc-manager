import { describe, expect, it } from "vitest";
import { actualMembers, checkAttendance, teamResultsComplete } from "./attendance";

const roster = [
  { registrationId: 1, memberId: 10, absent: false },
  { registrationId: 2, memberId: 11, absent: true },
  { registrationId: 3, memberId: null, absent: false }, // guest
];

describe("actualMembers", () => {
  it("counts present members and added members, never guests or no-shows", () => {
    expect(actualMembers(roster, [20, 10])).toEqual([10, 20]);
  });
});

describe("teamResultsComplete", () => {
  const m = (home: number, away: number, g: number | null) => ({ home, away, homeGoals: g, awayGoals: g });
  it("needs every match of the team to have a result", () => {
    expect(teamResultsComplete(1, [m(1, 2, 1), m(3, 1, 0), m(2, 3, null)])).toBe(true);
    expect(teamResultsComplete(1, [m(1, 2, 1), m(3, 1, null)])).toBe(false);
    expect(teamResultsComplete(1, [m(2, 3, 1)])).toBe(false);
  });
});

describe("checkAttendance", () => {
  const active = new Set([10, 11, 20, 21, 30]);
  it("accepts no-shows from the roster and active members from outside", () => {
    expect(checkAttendance({ absent: [2], extras: [20] }, roster, new Set([30]), active)).toBeNull();
  });
  it("rejects unknown entries, duplicates, roster members as extras and inactive members", () => {
    expect(checkAttendance({ absent: [9], extras: [] }, roster, new Set(), active)).toBe("attendanceInvalid");
    expect(checkAttendance({ absent: [2, 2], extras: [] }, roster, new Set(), active)).toBe("attendanceInvalid");
    expect(checkAttendance({ absent: [], extras: [10] }, roster, new Set(), active)).toBe("attendanceInvalid");
    expect(checkAttendance({ absent: [], extras: [20, 20] }, roster, new Set(), active)).toBe("attendanceInvalid");
    expect(checkAttendance({ absent: [], extras: [99] }, roster, new Set(), active)).toBe("attendanceInvalid");
  });
  it("rejects a member who really plays for another team", () => {
    expect(checkAttendance({ absent: [], extras: [30] }, roster, new Set([30]), active)).toBe("attendanceOtherTeam");
  });
});
