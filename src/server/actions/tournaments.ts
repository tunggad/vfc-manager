"use server";

import { and, eq, inArray, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb, type DB } from "@/db/client";
import { auditLog, members, registrations, seasons, tournaments } from "@/db/schema";
import { POSITIONS } from "@/domain/positions";
import { adminCanEdit, promotions, registrationOpen, statusForNew } from "@/domain/registration";
import { zonedToUtc } from "@/domain/time";
import { leaveGroup as leaveGroupIds, mergeGroups } from "@/domain/together";
import { requireMember } from "../auth";
import { APP_TZ, getActiveSeason, getCurrentTournament } from "../tournaments";

export type FormState = { error?: string; ok?: boolean };

type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

function refresh() {
  revalidatePath("/[locale]", "layout");
}

const audit = (tx: Tx | DB, actorId: number, action: string, payload: unknown) =>
  tx.insert(auditLog).values({ actorId, action, payload }).run();

/** Moves waitlisted entries up while there is room. Call inside the same transaction. */
function fillFromWaitlist(tx: Tx, tournamentId: number) {
  const t = tx.select().from(tournaments).where(eq(tournaments.id, tournamentId)).get();
  if (!t) return;
  const rows = tx.select().from(registrations).where(eq(registrations.tournamentId, tournamentId)).all();
  const ids = promotions(rows.map((r) => ({ id: r.id, status: r.status, queuedAt: r.queuedAt.getTime() })), t.maxPlayers);
  if (ids.length) {
    tx.update(registrations).set({ status: "IN", updatedAt: new Date() }).where(inArray(registrations.id, ids)).run();
  }
}

/** Takes an entry out of its "play together" group (a group of one is dissolved). Same transaction. */
function clearGroup(tx: Tx, entryId: number) {
  const r = tx.select().from(registrations).where(eq(registrations.id, entryId)).get();
  if (!r || r.togetherGroup === null) return;
  const rows = tx
    .select({ id: registrations.id, group: registrations.togetherGroup })
    .from(registrations)
    .where(and(eq(registrations.tournamentId, r.tournamentId), eq(registrations.togetherGroup, r.togetherGroup)))
    .all();
  const ids = leaveGroupIds(rows, entryId);
  if (ids.length) tx.update(registrations).set({ togetherGroup: null }).where(inArray(registrations.id, ids)).run();
}

function inCount(tx: Tx, tournamentId: number) {
  return tx
    .select({ id: registrations.id })
    .from(registrations)
    .where(and(eq(registrations.tournamentId, tournamentId), eq(registrations.status, "IN")))
    .all().length;
}

/** Puts a member (back) in the queue: IN if there is room, else WAITLIST. */
function enqueueMember(tx: Tx, tournamentId: number, memberId: number) {
  const nowDate = new Date();
  const existing = tx
    .select()
    .from(registrations)
    .where(and(eq(registrations.tournamentId, tournamentId), eq(registrations.memberId, memberId)))
    .get();
  if (existing && existing.status !== "OUT") return existing.status;
  const t = tx.select().from(tournaments).where(eq(tournaments.id, tournamentId)).get()!;
  const status = statusForNew(inCount(tx, tournamentId), t.maxPlayers);
  if (existing) {
    tx.update(registrations)
      .set({ status, queuedAt: nowDate, updatedAt: nowDate, removedReason: null, removedBy: null, removedAt: null, togetherGroup: null })
      .where(eq(registrations.id, existing.id))
      .run();
  } else {
    tx.insert(registrations).values({ tournamentId, memberId, status, queuedAt: nowDate, updatedAt: nowDate }).run();
  }
  return status;
}

// ---------------------------------------------------------------------------
// Seasons (ADMIN)

const seasonSchema = z.object({
  name: z.string().trim().min(2).max(40),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function startSeason(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireMember("ADMIN");
  const parsed = seasonSchema.safeParse({ name: form.get("name"), startDate: form.get("startDate") });
  if (!parsed.success) return { error: "seasonInvalid" };
  if (getActiveSeason()) return { error: "seasonActive" };
  const db = getDb();
  db.transaction((tx) => {
    const s = tx.insert(seasons).values(parsed.data).returning({ id: seasons.id }).get();
    audit(tx, me.id, "season.start", { id: s.id, ...parsed.data });
  });
  refresh();
  return { ok: true };
}

export async function endSeason(seasonId: number, endDate: string): Promise<FormState> {
  const me = await requireMember("ADMIN");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return { error: "seasonInvalid" };
  const db = getDb();
  const s = db.select().from(seasons).where(eq(seasons.id, seasonId)).get();
  if (!s || s.status !== "ACTIVE") return { error: "notAllowed" };
  const open = db
    .select({ id: tournaments.id })
    .from(tournaments)
    .where(and(eq(tournaments.seasonId, seasonId), ne(tournaments.status, "CLOSED")))
    .get();
  if (open) return { error: "tournamentStillOpen" };
  db.transaction((tx) => {
    tx.update(seasons).set({ status: "CLOSED", endDate }).where(eq(seasons.id, seasonId)).run();
    audit(tx, me.id, "season.end", { id: seasonId, endDate });
  });
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Tournaments (ADMIN)

const tournamentSchema = z.object({
  date: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  deadlineDate: z.string(),
  deadlineTime: z.string(),
  location: z.string().trim().max(80).optional(),
  maxPlayers: z.coerce.number().int().min(8).max(80),
});

function parseTournament(form: FormData) {
  const parsed = tournamentSchema.safeParse({
    date: form.get("date"),
    startTime: form.get("startTime"),
    endTime: form.get("endTime"),
    deadlineDate: form.get("deadlineDate"),
    deadlineTime: form.get("deadlineTime"),
    location: form.get("location") || undefined,
    maxPlayers: form.get("maxPlayers"),
  });
  if (!parsed.success) return { error: "tournamentInvalid" as const };
  const startsAt = zonedToUtc(parsed.data.date, parsed.data.startTime, APP_TZ);
  const regDeadline = zonedToUtc(parsed.data.deadlineDate, parsed.data.deadlineTime, APP_TZ);
  const endsAt = zonedToUtc(parsed.data.date, parsed.data.endTime, APP_TZ);
  if (!startsAt || !endsAt || !regDeadline) return { error: "tournamentInvalid" as const };
  if (endsAt <= startsAt) return { error: "endBeforeStart" as const };
  if (regDeadline > startsAt) return { error: "deadlineAfterStart" as const };
  return { values: { startsAt, endsAt, regDeadline, location: parsed.data.location ?? null, maxPlayers: parsed.data.maxPlayers } };
}

export async function createTournament(_prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireMember("ADMIN");
  const season = getActiveSeason();
  if (!season) return { error: "noActiveSeason" };
  if (getCurrentTournament()) return { error: "tournamentStillOpen" };
  const p = parseTournament(form);
  if ("error" in p) return { error: p.error };
  if (p.values.startsAt < new Date()) return { error: "startInPast" };
  getDb().transaction((tx) => {
    const t = tx.insert(tournaments).values({ seasonId: season.id, ...p.values }).returning({ id: tournaments.id }).get();
    audit(tx, me.id, "tournament.create", { id: t.id });
  });
  refresh();
  return { ok: true };
}

export async function updateTournament(tournamentId: number, _prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireMember("ADMIN");
  const p = parseTournament(form);
  if ("error" in p) return { error: p.error };
  const db = getDb();
  const t = db.select().from(tournaments).where(eq(tournaments.id, tournamentId)).get();
  if (!t || !adminCanEdit(t)) return { error: "notAllowed" };
  db.transaction((tx) => {
    tx.update(tournaments).set(p.values).where(eq(tournaments.id, tournamentId)).run();
    fillFromWaitlist(tx, tournamentId); // capacity may have gone up
    audit(tx, me.id, "tournament.update", { id: tournamentId });
  });
  refresh();
  return { ok: true };
}

export async function deleteTournament(tournamentId: number): Promise<FormState> {
  const me = await requireMember("ADMIN");
  const db = getDb();
  const t = db.select().from(tournaments).where(eq(tournaments.id, tournamentId)).get();
  if (!t || !adminCanEdit(t)) return { error: "notAllowed" };
  db.transaction((tx) => {
    tx.delete(registrations).where(eq(registrations.tournamentId, tournamentId)).run();
    tx.delete(tournaments).where(eq(tournaments.id, tournamentId)).run();
    audit(tx, me.id, "tournament.delete", { id: tournamentId });
  });
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Registration (members)

export async function register(tournamentId: number): Promise<FormState> {
  const me = await requireMember();
  if (!me.position1) return { error: "noPositions" };
  const db = getDb();
  const t = db.select().from(tournaments).where(eq(tournaments.id, tournamentId)).get();
  if (!t || !registrationOpen(t)) return { error: "registrationClosed" };
  db.transaction((tx) => {
    const status = enqueueMember(tx, tournamentId, me.id);
    audit(tx, me.id, "registration.in", { tournamentId, status });
  });
  refresh();
  return { ok: true };
}

export async function withdraw(tournamentId: number): Promise<FormState> {
  const me = await requireMember();
  const db = getDb();
  const t = db.select().from(tournaments).where(eq(tournaments.id, tournamentId)).get();
  if (!t || !registrationOpen(t)) return { error: "registrationClosed" };
  const mine = db
    .select({ id: registrations.id })
    .from(registrations)
    .where(and(eq(registrations.tournamentId, tournamentId), eq(registrations.memberId, me.id)))
    .get();
  db.transaction((tx) => {
    if (mine) clearGroup(tx, mine.id);
    tx.update(registrations)
      .set({ status: "OUT", updatedAt: new Date() })
      .where(and(eq(registrations.tournamentId, tournamentId), eq(registrations.memberId, me.id)))
      .run();
    fillFromWaitlist(tx, tournamentId);
    audit(tx, me.id, "registration.out", { tournamentId });
  });
  refresh();
  return { ok: true };
}

const guestSchema = z.object({
  guestName: z.string().trim().min(2).max(40),
  guestPosition: z.enum(POSITIONS),
  guestLevel: z.coerce.number().min(1).max(10),
});

/** Any member may bring a guest while registration is open; admins also afterwards. */
export async function addGuest(tournamentId: number, _prev: FormState, form: FormData): Promise<FormState> {
  const me = await requireMember();
  const parsed = guestSchema.safeParse({
    guestName: form.get("guestName"),
    guestPosition: form.get("guestPosition"),
    guestLevel: form.get("guestLevel"),
  });
  if (!parsed.success) return { error: "guestInvalid" };
  const db = getDb();
  const t = db.select().from(tournaments).where(eq(tournaments.id, tournamentId)).get();
  const allowed = t && (registrationOpen(t) || (me.role === "ADMIN" && adminCanEdit(t)));
  if (!t || !allowed) return { error: "registrationClosed" };
  db.transaction((tx) => {
    const nowDate = new Date();
    const status = statusForNew(inCount(tx, tournamentId), t.maxPlayers);
    tx.insert(registrations)
      .values({ tournamentId, ...parsed.data, invitedBy: me.id, status, queuedAt: nowDate, updatedAt: nowDate })
      .run();
    audit(tx, me.id, "registration.guest", { tournamentId, name: parsed.data.guestName });
  });
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Admin changes to the list (and members removing the guest they brought)

const reasonSchema = z.string().trim().min(3).max(200);

/**
 * Takes an entry off the list. Members may remove their own guest while registration is open.
 * Admins may remove anyone until teams are made; removing someone else needs a reason,
 * which every member can see on the weekly page.
 */
export async function removeEntry(entryId: number, reason?: string): Promise<FormState> {
  const me = await requireMember();
  const db = getDb();
  const r = db.select().from(registrations).where(eq(registrations.id, entryId)).get();
  if (!r || r.status === "OUT") return { error: "notAllowed" };
  const t = db.select().from(tournaments).where(eq(tournaments.id, r.tournamentId)).get()!;
  const ownEntry = r.memberId === me.id || (!r.memberId && r.invitedBy === me.id);
  const isAdmin = me.role === "ADMIN" && adminCanEdit(t);
  if (!isAdmin && !(ownEntry && !r.memberId && registrationOpen(t))) return { error: "notAllowed" };

  let removedReason: string | null = null;
  if (!ownEntry) {
    const parsed = reasonSchema.safeParse(reason ?? "");
    if (!parsed.success) return { error: "reasonRequired" };
    removedReason = parsed.data;
  }
  const nowDate = new Date();
  db.transaction((tx) => {
    clearGroup(tx, entryId);
    tx.update(registrations)
      .set({
        status: "OUT",
        updatedAt: nowDate,
        removedReason,
        removedBy: removedReason ? me.id : null,
        removedAt: removedReason ? nowDate : null,
      })
      .where(eq(registrations.id, entryId))
      .run();
    fillFromWaitlist(tx, r.tournamentId);
    audit(tx, me.id, "registration.remove", { entryId, memberId: r.memberId, guest: r.guestName, reason: removedReason });
  });
  refresh();
  return { ok: true };
}

/** Admin moves a waitlisted player in, even when that goes over the limit. */
export async function promoteEntry(entryId: number): Promise<FormState> {
  const me = await requireMember("ADMIN");
  const db = getDb();
  const r = db.select().from(registrations).where(eq(registrations.id, entryId)).get();
  if (!r || r.status !== "WAITLIST") return { error: "notAllowed" };
  const t = db.select().from(tournaments).where(eq(tournaments.id, r.tournamentId)).get()!;
  if (!adminCanEdit(t)) return { error: "notAllowed" };
  db.transaction((tx) => {
    tx.update(registrations).set({ status: "IN", updatedAt: new Date() }).where(eq(registrations.id, entryId)).run();
    audit(tx, me.id, "registration.promote", { entryId });
  });
  refresh();
  return { ok: true };
}

/** Admin signs up a member (e.g. someone who asked in the group chat). */
export async function adminAddMember(tournamentId: number, memberId: number): Promise<FormState> {
  const me = await requireMember("ADMIN");
  const db = getDb();
  const t = db.select().from(tournaments).where(eq(tournaments.id, tournamentId)).get();
  const m = db.select().from(members).where(eq(members.id, memberId)).get();
  if (!t || !adminCanEdit(t) || !m || m.status !== "ACTIVE") return { error: "notAllowed" };
  if (!m.position1) return { error: "memberNoPositions" };
  db.transaction((tx) => {
    const status = enqueueMember(tx, tournamentId, memberId);
    audit(tx, me.id, "registration.adminAdd", { tournamentId, memberId, status });
  });
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// "Play together" wishes

/**
 * Who may change the group of an entry: admins while the list can be edited (status OPEN, also
 * after the deadline); members while registration is open, for themselves and the guests they brought.
 */
function canChangeGroup(me: { id: number; role: string }, t: { status: string; regDeadline: Date }, r: { memberId: number | null; invitedBy: number | null }) {
  if (me.role === "ADMIN" && adminCanEdit(t)) return true;
  const own = r.memberId === me.id || (!r.memberId && r.invitedBy === me.id);
  return own && registrationOpen(t);
}

/** Puts `targetId` (with its group) in one group with `anchorId` (with its group). */
export async function groupAdd(anchorId: number, targetId: number): Promise<FormState> {
  const me = await requireMember();
  const db = getDb();
  const anchor = db.select().from(registrations).where(eq(registrations.id, anchorId)).get();
  const target = db.select().from(registrations).where(eq(registrations.id, targetId)).get();
  if (!anchor || !target || anchor.tournamentId !== target.tournamentId) return { error: "notAllowed" };
  if (anchor.status === "OUT" || target.status === "OUT") return { error: "notAllowed" };
  const t = db.select().from(tournaments).where(eq(tournaments.id, anchor.tournamentId)).get()!;
  if (!canChangeGroup(me, t, anchor)) return { error: "notAllowed" };
  const rows = db
    .select({ id: registrations.id, group: registrations.togetherGroup })
    .from(registrations)
    .where(and(eq(registrations.tournamentId, t.id), ne(registrations.status, "OUT")))
    .all();
  const merged = mergeGroups(rows, anchorId, targetId);
  if ("error" in merged) return { error: merged.error };
  db.transaction((tx) => {
    tx.update(registrations).set({ togetherGroup: merged.group }).where(inArray(registrations.id, merged.ids)).run();
    audit(tx, me.id, "registration.together", { tournamentId: t.id, ids: merged.ids });
  });
  refresh();
  return { ok: true };
}

/** Takes an entry out of its group. */
export async function groupRemove(entryId: number): Promise<FormState> {
  const me = await requireMember();
  const db = getDb();
  const r = db.select().from(registrations).where(eq(registrations.id, entryId)).get();
  if (!r || r.togetherGroup === null) return { error: "notAllowed" };
  const t = db.select().from(tournaments).where(eq(tournaments.id, r.tournamentId)).get()!;
  if (!canChangeGroup(me, t, r)) return { error: "notAllowed" };
  db.transaction((tx) => {
    clearGroup(tx, entryId);
    audit(tx, me.id, "registration.apart", { tournamentId: t.id, entryId });
  });
  refresh();
  return { ok: true };
}
