import "server-only";
import { and, asc, desc, eq, inArray, lt } from "drizzle-orm";
import { getDb } from "@/db/client";
import { members, teamExtras, teamPlayers, teams, tournaments, type TeamColor, type Tournament } from "@/db/schema";
import { pairKey, type BalancePlayer, type TeamStats } from "@/domain/balancer";
import { attrSetFor, type Position } from "@/domain/positions";
import { playerLines, type Lines } from "@/domain/strength";
import { groupLabels, togetherPairs } from "@/domain/together";
import { getPlayersByIds } from "./players";
import { getEntries } from "./tournaments";

/** What the team builder shows about a player (no social data). */
export type BuilderPlayer = {
  id: number; // registration id
  memberId: number | null;
  name: string;
  shirtNumber: number | null;
  positions: Position[];
  /** Score per position, one decimal; missing when the player has no rating for it. */
  scores: Partial<Record<Position, number>>;
  isLead: boolean;
  isGuest: boolean;
  /** Defensive/offensive strength per position (1–10). */
  lines: Partial<Record<Position, Lines>>;
  /** "Play together" group: id, label (A, B…) and color slot. */
  group: { id: number; label: string; color: number } | null;
};

/** Team stats safe to show to admins: morale only for teams of 4+, rounded. */
export type PublicStats = Omit<TeamStats, "morale"> & { morale: number | null };

export const MORALE_MIN_TEAM = 4;

export function publicStats(s: TeamStats): PublicStats {
  return {
    ...s,
    morale: s.size >= MORALE_MIN_TEAM && s.morale !== undefined ? Math.round(s.morale * 10) / 10 : null,
  };
}

/** Confirmed (IN) players of a tournament, as balancer input and as display data. */
export function builderPlayers(tournamentId: number): {
  players: BuilderPlayer[];
  input: BalancePlayer[];
  together: Set<string>;
} {
  const entries = getEntries(tournamentId).filter((e) => e.status === "IN");
  const labels = groupLabels(entries);
  const views = getPlayersByIds(entries.flatMap((e) => (e.memberId ? [e.memberId] : [])));
  const players: BuilderPlayer[] = entries.map((e) => {
    const v = e.memberId ? views.get(e.memberId) : undefined;
    const scores: Partial<Record<Position, number>> = {};
    if (v) for (const s of v.scores) if (s.total !== undefined) scores[s.position] = s.total;
    if (e.isGuest && e.positions[0]) scores[e.positions[0]] = e.guestLevel ?? 5;
    // Guests have no attributes: their level counts for both.
    const lines: Partial<Record<Position, Lines>> = {};
    for (const pos of e.positions) {
      const l = v ? playerLines(v.attributes[attrSetFor(pos)], pos) : undefined;
      if (l) lines[pos] = l;
    }
    return {
      id: e.id,
      memberId: e.memberId,
      name: e.name,
      shirtNumber: e.shirtNumber,
      positions: e.positions,
      scores,
      isLead: v?.role === "LEAD",
      isGuest: e.isGuest,
      lines,
      group: e.group !== null && labels.has(e.group) ? { id: e.group, ...labels.get(e.group)! } : null,
    };
  });
  const input = players
    .filter((p) => p.positions.length > 0)
    .map(({ id, memberId, positions, scores, isLead, lines }) => ({ id, memberId, positions, scores, isLead, lines }));
  return { players, input, together: togetherPairs(entries) };
}

/** Member pairs who played in the same team in the latest earlier tournament with teams. */
export function lastWeekPairs(t: Tournament): Set<string> {
  const db = getDb();
  const prev = db
    .select({ id: tournaments.id })
    .from(tournaments)
    .innerJoin(teams, eq(teams.tournamentId, tournaments.id))
    .where(lt(tournaments.startsAt, t.startsAt))
    .orderBy(desc(tournaments.startsAt))
    .get();
  const pairs = new Set<string>();
  if (!prev) return pairs;
  const rows = db
    .select({ teamId: teamPlayers.teamId, memberId: teamPlayers.memberId })
    .from(teamPlayers)
    .innerJoin(teams, eq(teams.id, teamPlayers.teamId))
    .where(eq(teams.tournamentId, prev.id))
    .all();
  const byTeam = new Map<number, number[]>();
  for (const r of rows) if (r.memberId) byTeam.set(r.teamId, [...(byTeam.get(r.teamId) ?? []), r.memberId]);
  for (const ids of byTeam.values()) for (const a of ids) for (const b of ids) if (a < b) pairs.add(pairKey(a, b));
  return pairs;
}

export type SavedTeam = {
  id: number;
  idx: number;
  color: TeamColor;
  power: number;
  avgTotal: number;
  morale: number | null;
  /** Null for teams saved before these were recorded. */
  defense: number | null;
  offense: number | null;
  /** Set when the tournament is closed. */
  finalRank: number | null;
  players: {
    registrationId: number;
    memberId: number | null;
    name: string;
    shirtNumber: number | null;
    position: Position;
    score: number;
    isGuest: boolean;
    /** Member has the LEAD role (current role, not a snapshot). */
    isLead: boolean;
    /** Did not show up (confirmed after the matches). */
    absent: boolean;
  }[];
  /** Members who played for the team without being in it. */
  extras: { memberId: number; name: string; shirtNumber: number | null; isLead: boolean }[];
  /** Real players confirmed by (name), null if not yet. */
  attendanceBy: number | null;
};

/** Saved teams of a tournament, in order, with player names. */
export function getTeams(tournamentId: number): SavedTeam[] {
  const db = getDb();
  const list = db.select().from(teams).where(eq(teams.tournamentId, tournamentId)).orderBy(asc(teams.idx)).all();
  if (list.length === 0) return [];
  const entries = new Map(getEntries(tournamentId).map((e) => [e.id, e]));
  const rows = db
    .select()
    .from(teamPlayers)
    .where(inArray(teamPlayers.teamId, list.map((t) => t.id)))
    .orderBy(asc(teamPlayers.id))
    .all();
  const leads = new Set(
    db.select({ id: members.id }).from(members).where(eq(members.role, "LEAD")).all().map((m) => m.id),
  );
  const extras = db
    .select({ teamId: teamExtras.teamId, memberId: teamExtras.memberId, name: members.displayName, shirtNumber: members.shirtNumber, role: members.role })
    .from(teamExtras)
    .innerJoin(members, eq(members.id, teamExtras.memberId))
    .where(inArray(teamExtras.teamId, list.map((t) => t.id)))
    .orderBy(asc(teamExtras.id))
    .all();
  return list.map((t) => ({
    id: t.id,
    idx: t.idx,
    color: t.color,
    power: t.power,
    avgTotal: t.avgTotal,
    morale: t.morale,
    defense: t.defense,
    offense: t.offense,
    finalRank: t.finalRank,
    attendanceBy: t.attendanceBy,
    extras: extras
      .filter((e) => e.teamId === t.id)
      .map((e) => ({ memberId: e.memberId, name: e.name, shirtNumber: e.shirtNumber, isLead: e.role === "LEAD" })),
    players: rows
      .filter((r) => r.teamId === t.id)
      .map((r) => {
        const e = entries.get(r.registrationId);
        return {
          registrationId: r.registrationId,
          memberId: r.memberId,
          name: e?.name ?? "?",
          shirtNumber: e?.shirtNumber ?? null,
          position: r.position,
          score: r.scoreSnapshot,
          isGuest: e?.isGuest ?? false,
          isLead: r.memberId !== null && leads.has(r.memberId),
          absent: r.absent,
        };
      }),
  }));
}

/** The team a member plays in (published tournaments only are shown by callers). */
export function teamOfMember(tournamentId: number, memberId: number) {
  return (
    getDb()
      .select({ id: teams.id, color: teams.color, idx: teams.idx })
      .from(teamPlayers)
      .innerJoin(teams, eq(teams.id, teamPlayers.teamId))
      .where(and(eq(teams.tournamentId, tournamentId), eq(teamPlayers.memberId, memberId)))
      .get() ?? null
  );
}
