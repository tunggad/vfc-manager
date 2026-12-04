"use server";

import { and, desc, eq, isNotNull, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { auditLog, matches, pointsLedger, seasons, teams, tournaments } from "@/db/schema";
import { closingRows, pointsRule, reversalRows } from "@/domain/ledger";
import { MATCH_MINUTES_MAX, MATCH_MINUTES_MIN } from "@/domain/schedule";
import { allPlayed, checkPodium, finalRanks } from "@/domain/standings";
import { requireMember } from "../auth";
import { buildSchedule, getMatches, getStandings, hasResults } from "../matches";
import { actualMembersOf } from "../attendance";
import { getTournament } from "../tournaments";

type Result = { error?: string; ok?: boolean };

const refresh = () => revalidatePath("/[locale]", "layout");

const scheduleSchema = z.object({
  matchMinutes: z.number().int().min(MATCH_MINUTES_MIN).max(MATCH_MINUTES_MAX).nullable(),
  breakMinutes: z.number().int().min(0).max(30),
  pitches: z.union([z.literal(1), z.literal(2)]),
  double: z.boolean(),
});

/** Changes match length, break, pitches or single/double round robin and rebuilds the schedule. Only before any result. */
export async function updateSchedule(tournamentId: number, input: z.input<typeof scheduleSchema>): Promise<Result> {
  const me = await requireMember("ADMIN");
  const parsed = scheduleSchema.safeParse(input);
  if (!parsed.success) return { error: "scheduleInvalid" };
  const t = getTournament(tournamentId);
  if (!t || t.status !== "PUBLISHED") return { error: "notAllowed" };
  if (hasResults(getMatches(tournamentId))) return { error: "scheduleHasResults" };
  const settings = { ...((t.settings as object | null) ?? {}), schedule: parsed.data };
  getDb().transaction((tx) => {
    tx.update(tournaments).set({ settings }).where(eq(tournaments.id, tournamentId)).run();
    buildSchedule(tx, tournamentId);
    tx.insert(auditLog).values({ actorId: me.id, action: "schedule.update", payload: { tournamentId, ...parsed.data } }).run();
  });
  refresh();
  return { ok: true };
}

const goals = z.number().int().min(0).max(99).nullable();

/**
 * Enters, changes or clears (both null) the result of a match. The first result moves the
 * tournament to LIVE (teams can no longer be changed); clearing the last one moves it back.
 */
export async function saveResult(matchId: number, homeGoals: number | null, awayGoals: number | null): Promise<Result> {
  const me = await requireMember("ADMIN");
  const h = goals.safeParse(homeGoals);
  const a = goals.safeParse(awayGoals);
  if (!h.success || !a.success || (h.data === null) !== (a.data === null)) return { error: "resultInvalid" };
  const db = getDb();
  const m = db.select().from(matches).where(eq(matches.id, matchId)).get();
  if (!m) return { error: "notAllowed" };
  const t = getTournament(m.tournamentId);
  if (!t || (t.status !== "PUBLISHED" && t.status !== "LIVE")) return { error: "notAllowed" };
  db.transaction((tx) => {
    tx.update(matches).set({ homeGoals: h.data, awayGoals: a.data, enteredBy: me.id, updatedAt: new Date() }).where(eq(matches.id, matchId)).run();
    const any = tx
      .select({ id: matches.id })
      .from(matches)
      .where(and(eq(matches.tournamentId, t.id), isNotNull(matches.homeGoals)))
      .all().length;
    const status = any > 0 ? "LIVE" : "PUBLISHED";
    if (status !== t.status) tx.update(tournaments).set({ status }).where(eq(tournaments.id, t.id)).run();
    tx.insert(auditLog)
      .values({ actorId: me.id, action: "match.result", payload: { matchId, homeGoals: h.data, awayGoals: a.data } })
      .run();
  });
  refresh();
  return { ok: true };
}

const closeSchema = z.object({ first: z.number().int(), second: z.number().int(), note: z.string().trim().max(300).optional() });

/**
 * Closes the tournament when all results are in: stores the final places and adds +2 for every
 * member who really played for the winner team and +1 for the runner-up team to the season points.
 * If 1st or 2nd place is tied the admin chooses and must write a note (3–300 characters).
 */
export async function closeTournament(tournamentId: number, input: z.input<typeof closeSchema>): Promise<Result> {
  const me = await requireMember("ADMIN");
  const parsed = closeSchema.safeParse(input);
  if (!parsed.success) return { error: "notAllowed" };
  const t = getTournament(tournamentId);
  if (!t || t.status !== "LIVE") return { error: "notAllowed" };
  const list = getMatches(tournamentId);
  if (!allPlayed(list)) return { error: "resultsMissing" };
  const rows = getStandings(tournamentId, list);
  const { first, second } = parsed.data;
  const check = checkPodium(rows, first, second);
  if (!check.ok) return { error: "podiumInvalid" };
  const note = parsed.data.note ?? "";
  if (check.needsNote && note.length < 3) return { error: "rankNoteRequired" };
  const ranks = finalRanks(rows, first, second);
  const db = getDb();
  // Only members who really played (no-shows excluded, members added by the LEAD included).
  // +2/+1 from 4 teams; with 3 teams or fewer only the winners get +1.
  const ledger = closingRows(actualMembersOf(first), actualMembersOf(second), pointsRule(rows.length));
  db.transaction((tx) => {
    for (const [teamId, rank] of ranks) tx.update(teams).set({ finalRank: rank }).where(eq(teams.id, teamId)).run();
    for (const r of ledger) {
      tx.insert(pointsLedger).values({ seasonId: t.seasonId, tournamentId, memberId: r.memberId, points: r.points, reason: r.reason, createdBy: me.id }).run();
    }
    tx.update(tournaments)
      .set({ status: "CLOSED", closedAt: new Date(), rankNote: check.needsNote ? note : null })
      .where(eq(tournaments.id, tournamentId))
      .run();
    tx.insert(auditLog)
      .values({ actorId: me.id, action: "tournament.close", payload: { tournamentId, first, second, note: check.needsNote ? note : null, points: ledger.length } })
      .run();
  });
  refresh();
  return { ok: true };
}

/**
 * Reopens the latest closed tournament of the active season (when no other tournament is
 * running): the season points it gave are reversed and results can be corrected.
 */
export async function reopenTournament(tournamentId: number): Promise<Result> {
  const me = await requireMember("ADMIN");
  const db = getDb();
  const t = getTournament(tournamentId);
  if (!t || t.status !== "CLOSED") return { error: "notAllowed" };
  const season = db.select().from(seasons).where(eq(seasons.id, t.seasonId)).get();
  if (!season || season.status !== "ACTIVE") return { error: "reopenSeasonClosed" };
  if (db.select({ id: tournaments.id }).from(tournaments).where(ne(tournaments.status, "CLOSED")).get()) return { error: "reopenOtherOpen" };
  const latest = db
    .select({ id: tournaments.id })
    .from(tournaments)
    .where(and(eq(tournaments.seasonId, t.seasonId), eq(tournaments.status, "CLOSED")))
    .orderBy(desc(tournaments.startsAt))
    .get();
  if (latest?.id !== t.id) return { error: "reopenNotLatest" };
  const ledger = db
    .select({ memberId: pointsLedger.memberId, tournamentId: pointsLedger.tournamentId, points: pointsLedger.points })
    .from(pointsLedger)
    .where(eq(pointsLedger.tournamentId, tournamentId))
    .all();
  const reversal = reversalRows(ledger, tournamentId);
  db.transaction((tx) => {
    for (const r of reversal) {
      tx.insert(pointsLedger).values({ seasonId: t.seasonId, tournamentId, memberId: r.memberId, points: r.points, reason: r.reason, createdBy: me.id }).run();
    }
    tx.update(teams).set({ finalRank: null }).where(eq(teams.tournamentId, tournamentId)).run();
    tx.update(tournaments).set({ status: "LIVE", closedAt: null }).where(eq(tournaments.id, tournamentId)).run();
    tx.insert(auditLog).values({ actorId: me.id, action: "tournament.reopen", payload: { tournamentId, reversed: reversal.length } }).run();
  });
  refresh();
  return { ok: true };
}
