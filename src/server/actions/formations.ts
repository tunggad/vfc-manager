"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { auditLog, teams } from "@/db/schema";
import { TEMPLATE_IDS, validLineup, type Lineup } from "@/domain/formation";
import { requireMember } from "../auth";
import { canEditFormation, getTeamFormation } from "../formations";

const id = z.number().int();
const unit = z.number().min(0).max(1);
const lineupSchema = z.object({
  template: z.enum(TEMPLATE_IDS),
  slots: z.array(id.nullable()).max(8),
  free: z.array(z.object({ id, x: unit, y: unit })).max(8),
  bench: z.array(id).max(40),
});

type Result = { error?: string; ok?: boolean; version?: number };

/**
 * Saves a team's lineup (null = back to the automatic proposal). `baseVersion` must be the
 * version the editor started from; otherwise someone else saved in between.
 */
export async function saveFormation(teamId: number, baseVersion: number, lineup: Lineup | null): Promise<Result> {
  const me = await requireMember();
  const f = getTeamFormation(teamId);
  if (!f || !canEditFormation(me, f)) return { error: "notAllowed" };
  let value: Lineup | null = null;
  if (lineup) {
    const parsed = lineupSchema.safeParse(lineup);
    if (!parsed.success || !validLineup(parsed.data, f.players.map((p) => p.id))) return { error: "formationInvalid" };
    value = parsed.data;
  }
  const version = baseVersion + 1;
  const res = getDb()
    .update(teams)
    .set({ formation: value, formationVersion: version, formationBy: me.id, formationAt: new Date() })
    .where(and(eq(teams.id, teamId), eq(teams.formationVersion, baseVersion)))
    .run();
  if (res.changes === 0) return { error: "formationConflict" };
  getDb()
    .insert(auditLog)
    .values({ actorId: me.id, action: value ? "formation.save" : "formation.reset", payload: { teamId, template: value?.template ?? null, version } })
    .run();
  revalidatePath("/[locale]", "layout");
  return { ok: true, version };
}
