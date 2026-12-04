"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { auditLog, members, teamExtras, teamPlayers, teams } from "@/db/schema";
import { checkAttendance } from "@/domain/attendance";
import { requireMember } from "../auth";
import { actualByMember, getAttendance, rosterOf } from "../attendance";

const schema = z.object({ absent: z.array(z.number().int()).max(40), extras: z.array(z.number().int()).max(20) });

/**
 * Saves who really played for a team: registered players who did not show up (`absent`,
 * registration ids) and members who played without being in the team (`extras`, member ids).
 * Only after all of the team's matches have results, before the tournament is closed.
 */
export async function saveAttendance(teamId: number, input: z.input<typeof schema>): Promise<{ error?: string; ok?: boolean }> {
  const me = await requireMember();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: "attendanceInvalid" };
  const view = getAttendance(teamId, me);
  if (!view) return { error: "notAllowed" };
  if (!view.editable) return { error: "attendanceNotYet" };
  if (!view.canEdit) return { error: "notAllowed" };
  const db = getDb();
  const team = db.select({ tournamentId: teams.tournamentId }).from(teams).where(eq(teams.id, teamId)).get()!;
  const elsewhere = new Set([...actualByMember(team.tournamentId)].filter(([, t]) => t !== teamId).map(([m]) => m));
  const active = new Set(db.select({ id: members.id }).from(members).where(eq(members.status, "ACTIVE")).all().map((m) => m.id));
  const roster = rosterOf(teamId);
  const error = checkAttendance(parsed.data, roster, elsewhere, active);
  if (error) return { error };
  const { absent, extras } = parsed.data;
  db.transaction((tx) => {
    tx.update(teamPlayers).set({ absent: false }).where(eq(teamPlayers.teamId, teamId)).run();
    if (absent.length) tx.update(teamPlayers).set({ absent: true }).where(and(eq(teamPlayers.teamId, teamId), inArray(teamPlayers.registrationId, absent))).run();
    tx.delete(teamExtras).where(eq(teamExtras.teamId, teamId)).run();
    for (const memberId of extras) tx.insert(teamExtras).values({ teamId, memberId, addedBy: me.id }).run();
    tx.update(teams).set({ attendanceBy: me.id, attendanceAt: new Date() }).where(eq(teams.id, teamId)).run();
    tx.insert(auditLog).values({ actorId: me.id, action: "team.attendance", payload: { teamId, absent, extras } }).run();
  });
  revalidatePath("/[locale]", "layout");
  return { ok: true };
}
