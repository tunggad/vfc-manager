import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb, type DB } from "@/db/client";
import { matches, members, pointsLedger, seasons, teamExtras, teamPlayers, teams, tournaments, type TeamColor, type Tournament } from "@/db/schema";
import { leaderboard } from "@/domain/ledger";
import { matchMinutes, readScheduleSettings, scheduleMatches, slotCount, slotStart, type ScheduleSettings } from "@/domain/schedule";
import { standings, type StandingRow } from "@/domain/standings";

type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

export type MatchView = {
  id: number;
  slot: number;
  pitch: number;
  leg: number;
  startsAt: number;
  home: { id: number; color: TeamColor };
  away: { id: number; color: TeamColor };
  homeGoals: number | null;
  awayGoals: number | null;
};

export function getMatches(tournamentId: number): MatchView[] {
  const db = getDb();
  const colors = new Map(
    db.select({ id: teams.id, color: teams.color }).from(teams).where(eq(teams.tournamentId, tournamentId)).all().map((t) => [t.id, t.color]),
  );
  return db
    .select()
    .from(matches)
    .where(eq(matches.tournamentId, tournamentId))
    .orderBy(asc(matches.slot), asc(matches.pitch))
    .all()
    .map((m) => ({
      id: m.id,
      slot: m.slot,
      pitch: m.pitch,
      leg: m.leg,
      startsAt: m.startsAt.getTime(),
      home: { id: m.homeTeamId, color: colors.get(m.homeTeamId)! },
      away: { id: m.awayTeamId, color: colors.get(m.awayTeamId)! },
      homeGoals: m.homeGoals,
      awayGoals: m.awayGoals,
    }));
}

export const hasResults = (list: { homeGoals: number | null }[]) => list.some((m) => m.homeGoals !== null);

export function getStandings(tournamentId: number, list = getMatches(tournamentId)): StandingRow[] {
  const ids = getDb().select({ id: teams.id }).from(teams).where(eq(teams.tournamentId, tournamentId)).orderBy(asc(teams.idx)).all();
  return standings(
    ids.map((t) => t.id),
    list.map((m) => ({ home: m.home.id, away: m.away.id, homeGoals: m.homeGoals, awayGoals: m.awayGoals })),
  );
}

export function scheduleSettings(t: Pick<Tournament, "settings">): ScheduleSettings {
  return readScheduleSettings(t.settings);
}

/** Match length, slot count and whether the last match ends after the tournament's end time. */
export function scheduleInfo(t: Tournament, list: { slot: number }[]) {
  const settings = scheduleSettings(t);
  const slots = slotCount(list);
  const minutes = matchMinutes(settings, slots, t.startsAt.getTime(), t.endsAt?.getTime() ?? null);
  const endMs = slots ? slotStart(t.startsAt.getTime(), slots - 1, minutes, settings.breakMinutes) + minutes * 60000 : t.startsAt.getTime();
  return { settings, slots, minutes, endMs, late: t.endsAt ? endMs > t.endsAt.getTime() : false };
}

/** (Re)creates all matches of a tournament from its saved teams and schedule settings. Call in a transaction. */
export function buildSchedule(tx: Tx, tournamentId: number) {
  const t = tx.select().from(tournaments).where(eq(tournaments.id, tournamentId)).get();
  if (!t) return;
  tx.delete(matches).where(eq(matches.tournamentId, tournamentId)).run();
  const list = tx.select({ id: teams.id }).from(teams).where(eq(teams.tournamentId, tournamentId)).orderBy(asc(teams.idx)).all();
  if (list.length < 2) return;
  const settings = readScheduleSettings(t.settings);
  const plan = scheduleMatches(list.length, { pitches: settings.pitches, double: settings.double });
  const minutes = matchMinutes(settings, slotCount(plan), t.startsAt.getTime(), t.endsAt?.getTime() ?? null);
  for (const m of plan) {
    tx.insert(matches)
      .values({
        tournamentId,
        slot: m.slot,
        pitch: m.pitch,
        leg: m.leg,
        startsAt: new Date(slotStart(t.startsAt.getTime(), m.slot, minutes, settings.breakMinutes)),
        homeTeamId: list[m.home].id,
        awayTeamId: list[m.away].id,
      })
      .run();
  }
}

/**
 * Members who really played in the closed tournaments of a season, as (member, tournament)
 * pairs: team players who showed up plus members added by the LEAD.
 */
function playedPairs(seasonId: number) {
  const db = getDb();
  const closed = and(eq(tournaments.seasonId, seasonId), eq(tournaments.status, "CLOSED"));
  const present = db
    .select({ memberId: teamPlayers.memberId, tournamentId: teams.tournamentId })
    .from(teamPlayers)
    .innerJoin(teams, eq(teams.id, teamPlayers.teamId))
    .innerJoin(tournaments, eq(tournaments.id, teams.tournamentId))
    .where(and(closed, eq(teamPlayers.absent, false)))
    .all()
    .filter((r): r is { memberId: number; tournamentId: number } => r.memberId !== null);
  const extra = db
    .select({ memberId: teamExtras.memberId, tournamentId: teams.tournamentId })
    .from(teamExtras)
    .innerJoin(teams, eq(teams.id, teamExtras.teamId))
    .innerJoin(tournaments, eq(tournaments.id, teams.tournamentId))
    .where(closed)
    .all();
  return [...present, ...extra];
}

export type LeaderboardEntry = ReturnType<typeof leaderboard>[number] & { name: string; shirtNumber: number | null };

export function seasonLeaderboard(seasonId: number): LeaderboardEntry[] {
  const db = getDb();
  const ledger = db
    .select({ memberId: pointsLedger.memberId, tournamentId: pointsLedger.tournamentId, points: pointsLedger.points, reason: pointsLedger.reason })
    .from(pointsLedger)
    .where(eq(pointsLedger.seasonId, seasonId))
    .orderBy(asc(pointsLedger.id))
    .all();
  const rows = leaderboard(ledger, playedPairs(seasonId));
  if (rows.length === 0) return [];
  const names = new Map(
    db
      .select({ id: members.id, name: members.displayName, shirt: members.shirtNumber })
      .from(members)
      .where(inArray(members.id, rows.map((r) => r.memberId)))
      .all()
      .map((m) => [m.id, m]),
  );
  return rows.map((r) => ({ ...r, name: names.get(r.memberId)?.name ?? "?", shirtNumber: names.get(r.memberId)?.shirt ?? null }));
}

export function getSeason(id: number) {
  return getDb().select().from(seasons).where(eq(seasons.id, id)).get() ?? null;
}

/** Closed tournaments of a season, newest first, with the winner and runner-up colors. */
export function closedTournaments(seasonId: number) {
  const db = getDb();
  const list = db
    .select()
    .from(tournaments)
    .where(and(eq(tournaments.seasonId, seasonId), eq(tournaments.status, "CLOSED")))
    .orderBy(desc(tournaments.startsAt))
    .all();
  if (list.length === 0) return [];
  const podium = db
    .select({ tournamentId: teams.tournamentId, color: teams.color, rank: teams.finalRank })
    .from(teams)
    .where(inArray(teams.tournamentId, list.map((t) => t.id)))
    .all();
  return list.map((t) => ({
    ...t,
    winner: podium.find((p) => p.tournamentId === t.id && p.rank === 1)?.color ?? null,
    runnerUp: podium.find((p) => p.tournamentId === t.id && p.rank === 2)?.color ?? null,
  }));
}

/** The most recently closed tournament (of any season), or null. */
export function lastClosedTournament() {
  return getDb().select().from(tournaments).where(eq(tournaments.status, "CLOSED")).orderBy(desc(tournaments.startsAt)).get() ?? null;
}
