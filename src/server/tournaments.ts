import "server-only";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import { getDb } from "@/db/client";
import { members, registrations, seasons, tournaments, type Registration, type Tournament } from "@/db/schema";
import type { Position } from "@/domain/positions";
import { DEFAULT_TZ } from "@/domain/time";
import { positionsOf } from "./players";

/** Time zone the group lives in; dates/times typed by admins are read in this zone. */
export const APP_TZ = process.env.APP_TIMEZONE || DEFAULT_TZ;

export function getActiveSeason() {
  return getDb().select().from(seasons).where(eq(seasons.status, "ACTIVE")).get() ?? null;
}

export function listSeasons() {
  return getDb().select().from(seasons).orderBy(desc(seasons.id)).all();
}

export function listTournaments(seasonId: number) {
  return getDb().select().from(tournaments).where(eq(tournaments.seasonId, seasonId)).orderBy(desc(tournaments.startsAt)).all();
}

/** The one tournament that is not CLOSED yet, if any. */
export function getCurrentTournament(): Tournament | null {
  return getDb().select().from(tournaments).where(ne(tournaments.status, "CLOSED")).orderBy(asc(tournaments.startsAt)).get() ?? null;
}

export function getTournament(id: number) {
  return getDb().select().from(tournaments).where(eq(tournaments.id, id)).get() ?? null;
}

export type Entry = {
  id: number;
  status: Registration["status"];
  queuedAt: number;
  memberId: number | null;
  name: string;
  shirtNumber: number | null;
  positions: Position[];
  isGuest: boolean;
  guestLevel: number | null;
  invitedBy: number | null;
  invitedByName: string | null;
  /** "Play together" group (id of one entry of the group), or null. */
  group: number | null;
  /** Set when an admin removed the entry. */
  removed: { reason: string; byName: string | null; at: number } | null;
};

/** All registrations of a tournament (including OUT), in queue order. */
export function getEntries(tournamentId: number): Entry[] {
  const db = getDb();
  const rows = db
    .select({ r: registrations, m: members })
    .from(registrations)
    .leftJoin(members, eq(members.id, registrations.memberId))
    .where(eq(registrations.tournamentId, tournamentId))
    .orderBy(asc(registrations.queuedAt), asc(registrations.id))
    .all();
  const names = new Map(db.select({ id: members.id, name: members.displayName }).from(members).all().map((m) => [m.id, m.name]));
  return rows.map(({ r, m }) => ({
    id: r.id,
    status: r.status,
    queuedAt: r.queuedAt.getTime(),
    memberId: r.memberId,
    name: m?.displayName ?? r.guestName ?? "?",
    shirtNumber: m?.shirtNumber ?? null,
    positions: m ? positionsOf(m) : r.guestPosition ? [r.guestPosition] : [],
    isGuest: !m,
    guestLevel: r.guestLevel,
    invitedBy: r.invitedBy,
    invitedByName: r.invitedBy ? names.get(r.invitedBy) ?? null : null,
    group: r.status === "OUT" ? null : r.togetherGroup,
    removed:
      r.status === "OUT" && r.removedReason
        ? { reason: r.removedReason, byName: r.removedBy ? names.get(r.removedBy) ?? null : null, at: r.removedAt?.getTime() ?? 0 }
        : null,
  }));
}

export function getMyEntry(tournamentId: number, memberId: number) {
  return getDb()
    .select()
    .from(registrations)
    .where(and(eq(registrations.tournamentId, tournamentId), eq(registrations.memberId, memberId)))
    .get() ?? null;
}
