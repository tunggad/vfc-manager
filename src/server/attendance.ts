import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { matches, members, teamExtras, teamPlayers, teams, tournaments, type Member } from "@/db/schema";
import { actualMembers, teamResultsComplete, type RosterEntry } from "@/domain/attendance";
import { getTeams } from "./teams";

export function rosterOf(teamId: number): RosterEntry[] {
  return getDb()
    .select({ registrationId: teamPlayers.registrationId, memberId: teamPlayers.memberId, absent: teamPlayers.absent })
    .from(teamPlayers)
    .where(eq(teamPlayers.teamId, teamId))
    .all();
}

export function extrasOf(teamId: number): number[] {
  return getDb().select({ memberId: teamExtras.memberId }).from(teamExtras).where(eq(teamExtras.teamId, teamId)).all().map((e) => e.memberId);
}

/** Members who really played for a team (gets the team's points). */
export const actualMembersOf = (teamId: number) => actualMembers(rosterOf(teamId), extrasOf(teamId));

/** memberId → teamId for everyone who really plays in a tournament. */
export function actualByMember(tournamentId: number): Map<number, number> {
  const ids = getDb().select({ id: teams.id }).from(teams).where(eq(teams.tournamentId, tournamentId)).all();
  const out = new Map<number, number>();
  for (const { id } of ids) for (const m of actualMembersOf(id)) out.set(m, id);
  return out;
}

export function teamComplete(teamId: number, tournamentId: number) {
  const list = getDb()
    .select({ home: matches.homeTeamId, away: matches.awayTeamId, homeGoals: matches.homeGoals, awayGoals: matches.awayGoals })
    .from(matches)
    .where(eq(matches.tournamentId, tournamentId))
    .all();
  return teamResultsComplete(teamId, list);
}

export type AttendanceView = {
  teamId: number;
  complete: boolean;
  editable: boolean;
  canEdit: boolean;
  roster: { registrationId: number; memberId: number | null; name: string; absent: boolean; isGuest: boolean }[];
  extras: { memberId: number; name: string }[];
  candidates: { id: number; name: string }[];
  confirmedBy: string | null;
  confirmedAt: Date | null;
};

/**
 * Attendance of one team for the team page. Editable while the tournament is LIVE and all of the
 * team's matches have results; by an admin or a LEAD of the team.
 */
export function getAttendance(teamId: number, me: Pick<Member, "id" | "role">): AttendanceView | null {
  const db = getDb();
  const row = db
    .select({ team: teams, status: tournaments.status })
    .from(teams)
    .innerJoin(tournaments, eq(tournaments.id, teams.tournamentId))
    .where(eq(teams.id, teamId))
    .get();
  if (!row) return null;
  const { team, status } = row;
  const roster = rosterOf(teamId);
  const extras = extrasOf(teamId);
  const names = new Map(
    db.select({ id: members.id, name: members.displayName, role: members.role, status: members.status }).from(members).orderBy(asc(members.displayName)).all().map((m) => [m.id, m]),
  );
  const complete = teamComplete(teamId, team.tournamentId);
  const editable = status === "LIVE" && complete;
  const inTeam = roster.some((r) => r.memberId === me.id) || extras.includes(me.id);
  const canEdit = editable && (me.role === "ADMIN" || (me.role === "LEAD" && inTeam));
  const elsewhere = actualByMember(team.tournamentId);
  const rosterMembers = new Set(roster.flatMap((r) => (r.memberId !== null ? [r.memberId] : [])));
  return {
    teamId,
    complete,
    editable,
    canEdit,
    roster: (getTeams(team.tournamentId).find((x) => x.id === teamId)?.players ?? []).map((p) => ({
      registrationId: p.registrationId,
      memberId: p.memberId,
      name: p.name,
      absent: p.absent,
      isGuest: p.isGuest,
    })),
    extras: extras.map((m) => ({ memberId: m, name: names.get(m)?.name ?? "?" })),
    candidates: canEdit
      ? [...names.values()]
          .filter((m) => m.status === "ACTIVE" && !rosterMembers.has(m.id) && !extras.includes(m.id) && (elsewhere.get(m.id) ?? teamId) === teamId)
          .map((m) => ({ id: m.id, name: m.name }))
      : [],
    confirmedBy: team.attendanceBy ? names.get(team.attendanceBy)?.name ?? null : null,
    confirmedAt: team.attendanceAt,
  };
}

export function attendanceStatus(tournamentId: number) {
  const db = getDb();
  const list = db.select().from(teams).where(eq(teams.tournamentId, tournamentId)).orderBy(asc(teams.idx)).all();
  const by = list.flatMap((t) => (t.attendanceBy ? [t.attendanceBy] : []));
  const names = by.length
    ? new Map(db.select({ id: members.id, name: members.displayName }).from(members).where(inArray(members.id, by)).all().map((m) => [m.id, m.name]))
    : new Map<number, string>();
  return list.map((t) => ({
    teamId: t.id,
    color: t.color,
    confirmedBy: t.attendanceBy ? names.get(t.attendanceBy) ?? "?" : null,
    absent: rosterOf(t.id).filter((r) => r.absent).length,
    extras: extrasOf(t.id).length,
  }));
}
