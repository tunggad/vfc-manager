"use server";

import { eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { auditLog, matches, teamPlayers, teams, TEAM_COLORS, tournaments } from "@/db/schema";
import { balance, evaluate, MAX_TEAMS, scoreAt, type TeamPlan } from "@/domain/balancer";
import { POSITIONS } from "@/domain/positions";
import { requireMember } from "../auth";
import { socialLookupFor } from "../ratings";
import { builderPlayers, lastWeekPairs, MORALE_MIN_TEAM, publicStats, type PublicStats } from "../teams";
import { buildSchedule } from "../matches";
import { newShareId } from "../formations";
import { getTournament } from "../tournaments";

type Result<T> = ({ ok: true } & T) | { ok?: false; error: string };

/** Teams can be (re)made until the first result is entered (status LIVE). */
const canBuild = (status: string) => status === "OPEN" || status === "DRAFT" || status === "PUBLISHED";

function load(tournamentId: number) {
  const t = getTournament(tournamentId);
  if (!t || !canBuild(t.status)) return null;
  const { input, together } = builderPlayers(tournamentId);
  const memberIds = input.flatMap((p) => (p.memberId ? [p.memberId] : []));
  // Social ratings stay on the server; only team-level morale leaves it.
  return { t, input, social: socialLookupFor(memberIds), lastWeek: lastWeekPairs(t), together };
}

const planSchema = z
  .array(z.array(z.object({ playerId: z.number().int(), position: z.enum(POSITIONS) })).max(40))
  .min(2)
  .max(MAX_TEAMS);

export type ProposalView = { teams: TeamPlan[]; stats: PublicStats[]; cost: number };

/** Runs the balancer and returns up to three proposals. */
export async function generateTeams(
  tournamentId: number,
  numTeams: number,
  seed: number,
): Promise<Result<{ proposals: ProposalView[] }>> {
  await requireMember("ADMIN");
  const ctx = load(tournamentId);
  if (!ctx) return { error: "notAllowed" };
  const k = Math.trunc(numTeams);
  if (!(k >= 2 && k <= MAX_TEAMS) || ctx.input.length < k * 2) return { error: "teamsTooFew" };
  const proposals = balance(ctx.input, k, {
    seed: Math.trunc(seed) >>> 0,
    social: ctx.social,
    lastWeekPairs: ctx.lastWeek,
    togetherPairs: ctx.together,
  });
  return {
    ok: true,
    proposals: proposals.map((p) => ({ teams: p.teams, cost: p.cost, stats: p.stats.map(publicStats) })),
  };
}

/** Checks that a plan puts every confirmed player in exactly one team, at one of their positions. */
function checkPlan(plan: TeamPlan[], input: ReturnType<typeof builderPlayers>["input"], complete: boolean) {
  const byId = new Map(input.map((p) => [p.id, p]));
  const seen = new Set<number>();
  for (const a of plan.flat()) {
    const p = byId.get(a.playerId);
    if (!p || seen.has(a.playerId) || !p.positions.includes(a.position)) return false;
    seen.add(a.playerId);
  }
  return !complete || seen.size === input.length;
}

/** Stats for a manually edited plan (players may still be unassigned). */
export async function evaluateTeams(tournamentId: number, plan: TeamPlan[]): Promise<Result<{ stats: PublicStats[]; cost: number }>> {
  await requireMember("ADMIN");
  const parsed = planSchema.safeParse(plan);
  if (!parsed.success) return { error: "notAllowed" };
  const ctx = load(tournamentId);
  if (!ctx || !checkPlan(parsed.data, ctx.input, false)) return { error: "notAllowed" };
  const ev = evaluate(ctx.input, parsed.data, { social: ctx.social, lastWeekPairs: ctx.lastWeek, togetherPairs: ctx.together });
  return { ok: true, stats: ev.stats.map(publicStats), cost: ev.cost };
}

const saveSchema = z.object({
  teams: z.array(z.object({ color: z.enum(TEAM_COLORS), players: planSchema.element })).min(2).max(MAX_TEAMS),
  publish: z.boolean(),
});

/**
 * Saves the teams with a snapshot of scores, power and morale.
 * Saving a draft does not change the status: registration stays open and members do not see
 * the teams. Publishing (status PUBLISHED) closes registration and shows the teams to everyone.
 * A published tournament can only be republished, not saved as a draft (hide the teams first).
 */
export async function saveTeams(tournamentId: number, payload: z.input<typeof saveSchema>): Promise<Result<object>> {
  const me = await requireMember("ADMIN");
  const parsed = saveSchema.safeParse(payload);
  if (!parsed.success) return { error: "notAllowed" };
  const ctx = load(tournamentId);
  if (!ctx) return { error: "notAllowed" };
  const plan = parsed.data.teams.map((t) => t.players);
  if (!checkPlan(plan, ctx.input, true)) return { error: "teamsIncomplete" };
  if (new Set(parsed.data.teams.map((t) => t.color)).size !== plan.length) return { error: "teamColorsTwice" };
  if (plan.some((t) => t.length === 0)) return { error: "teamsIncomplete" };

  const ev = evaluate(ctx.input, plan, { social: ctx.social, lastWeekPairs: ctx.lastWeek, togetherPairs: ctx.together });
  const byId = new Map(ctx.input.map((p) => [p.id, p]));
  if (!parsed.data.publish && ctx.t.status === "PUBLISHED") return { error: "notAllowed" };
  const status = parsed.data.publish ? "PUBLISHED" : ctx.t.status;
  getDb().transaction((tx) => {
    const old = tx.select({ id: teams.id }).from(teams).where(eq(teams.tournamentId, tournamentId)).all();
    tx.delete(matches).where(eq(matches.tournamentId, tournamentId)).run();
    if (old.length) tx.delete(teamPlayers).where(inArray(teamPlayers.teamId, old.map((o) => o.id))).run();
    tx.delete(teams).where(eq(teams.tournamentId, tournamentId)).run();
    parsed.data.teams.forEach((team, idx) => {
      const s = ev.stats[idx];
      const row = tx
        .insert(teams)
        .values({
          tournamentId,
          idx,
          color: team.color,
          shareId: newShareId(),
          power: s.power,
          avgTotal: s.avgTotal,
          defense: s.defense,
          offense: s.offense,
          morale: s.size >= MORALE_MIN_TEAM && s.morale !== undefined ? s.morale : null,
        })
        .returning({ id: teams.id })
        .get();
      for (const a of team.players) {
        const p = byId.get(a.playerId)!;
        tx.insert(teamPlayers)
          .values({
            teamId: row.id,
            registrationId: p.id,
            memberId: p.memberId,
            position: a.position,
            scoreSnapshot: Math.round(scoreAt(p, a.position) * 10) / 10,
          })
          .run();
      }
    });
    tx.update(tournaments).set({ status, numTeams: plan.length }).where(eq(tournaments.id, tournamentId)).run();
    // Publishing creates the match schedule (all results are still empty).
    if (status === "PUBLISHED") buildSchedule(tx, tournamentId);
    tx.insert(auditLog)
      .values({ actorId: me.id, action: parsed.data.publish ? "teams.publish" : "teams.save", payload: { tournamentId, teams: plan.length } })
      .run();
  });
  revalidatePath("/[locale]", "layout");
  return { ok: true };
}

/**
 * Hides published teams: back to OPEN, the teams stay as a draft. Registration is open again
 * until the deadline. (DRAFT, used by earlier versions to close registration, also goes back to OPEN.)
 */
export async function stepBack(tournamentId: number): Promise<{ error?: string }> {
  const me = await requireMember("ADMIN");
  const t = getTournament(tournamentId);
  if (!t || (t.status !== "PUBLISHED" && t.status !== "DRAFT")) return { error: "notAllowed" };
  const status = "OPEN";
  getDb().transaction((tx) => {
    tx.update(tournaments).set({ status }).where(eq(tournaments.id, tournamentId)).run();
    tx.insert(auditLog).values({ actorId: me.id, action: `tournament.${status.toLowerCase()}`, payload: { tournamentId } }).run();
  });
  revalidatePath("/[locale]", "layout");
  return {};
}
