/**
 * Who really played for a team. After all of a team's matches have results, its LEAD (or an
 * admin) marks registered players who did not show up and adds members who played without
 * being in the team. Only real players get the team's season points.
 */

export type RosterEntry = { registrationId: number; memberId: number | null; absent: boolean };
export type GoalsOf = { home: number; away: number; homeGoals: number | null; awayGoals: number | null };

/** Members who really played: present roster members plus added members (no duplicates, no guests). */
export function actualMembers(roster: readonly RosterEntry[], extras: readonly number[]): number[] {
  const ids = new Set<number>();
  for (const r of roster) if (!r.absent && r.memberId !== null) ids.add(r.memberId);
  for (const m of extras) ids.add(m);
  return [...ids];
}

/** True when the team has matches and every one of them has a result. */
export function teamResultsComplete(teamId: number, matches: readonly GoalsOf[]): boolean {
  const own = matches.filter((m) => m.home === teamId || m.away === teamId);
  return own.length > 0 && own.every((m) => m.homeGoals !== null && m.awayGoals !== null);
}

export type AttendanceInput = { absent: number[]; extras: number[] };

/**
 * Checks a change. `playingElsewhere` = members who really play for another team of the same
 * tournament. Returns an error code or null.
 */
export function checkAttendance(
  input: AttendanceInput,
  roster: readonly RosterEntry[],
  playingElsewhere: ReadonlySet<number>,
  activeMembers: ReadonlySet<number>,
): string | null {
  const regIds = new Set(roster.map((r) => r.registrationId));
  if (new Set(input.absent).size !== input.absent.length || !input.absent.every((id) => regIds.has(id))) return "attendanceInvalid";
  const rosterMembers = new Set(roster.flatMap((r) => (r.memberId !== null ? [r.memberId] : [])));
  if (new Set(input.extras).size !== input.extras.length) return "attendanceInvalid";
  for (const m of input.extras) {
    if (rosterMembers.has(m) || !activeMembers.has(m)) return "attendanceInvalid";
    if (playingElsewhere.has(m)) return "attendanceOtherTeam";
  }
  return null;
}
