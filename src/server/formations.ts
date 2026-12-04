import "server-only";
import { randomBytes } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { members, teams, tournaments, type Member, type TeamColor, type TournamentStatus } from "@/db/schema";
import { proposeLineup, reconcile, type Lineup, type LineupPlayer } from "@/domain/formation";
import { getEntries } from "./tournaments";
import { getTeams } from "./teams";

export const newShareId = () => randomBytes(9).toString("base64url");

/** Formations can be edited while the teams are published and the tournament is not closed. */
export const FORMATION_EDITABLE: TournamentStatus[] = ["PUBLISHED", "LIVE"];
/** Members (and the share link) see formations once teams are published. */
export const FORMATION_VISIBLE: TournamentStatus[] = ["PUBLISHED", "LIVE", "CLOSED"];

export type FormationPlayer = LineupPlayer & {
  memberId: number | null;
  name: string;
  shortName: string;
  shirtNumber: number | null;
  isLead: boolean;
  isGuest: boolean;
};

export type TeamFormation = {
  teamId: number;
  tournamentId: number;
  status: TournamentStatus;
  startsAt: Date;
  color: TeamColor;
  shareId: string;
  version: number;
  /** True when nothing is saved yet and the automatic proposal is shown. */
  isProposal: boolean;
  lineup: Lineup;
  players: FormationPlayer[];
  updatedBy: string | null;
  updatedAt: Date | null;
  /** All teams of the tournament, for switching between them. */
  siblings: { id: number; color: TeamColor }[];
};

/** Vietnamese names put the given name last: "Đặng Đức Phong" → "Phong". */
export const shortName = (name: string) => name.trim().split(/\s+/).at(-1) ?? name;

function readLineup(raw: unknown): Lineup | null {
  if (!raw || typeof raw !== "object") return null;
  const l = raw as Lineup;
  return Array.isArray(l.slots) && Array.isArray(l.bench) && Array.isArray(l.free) && typeof l.template === "string" ? l : null;
}

export function getTeamFormation(teamId: number): TeamFormation | null {
  const db = getDb();
  const row = db
    .select({ team: teams, t: tournaments })
    .from(teams)
    .innerJoin(tournaments, eq(tournaments.id, teams.tournamentId))
    .where(eq(teams.id, teamId))
    .get();
  if (!row) return null;
  let shareId = row.team.shareId;
  if (!shareId) {
    shareId = newShareId();
    db.update(teams).set({ shareId }).where(eq(teams.id, teamId)).run();
  }
  const saved = getTeams(row.t.id).find((x) => x.id === teamId)!;
  const entries = new Map(getEntries(row.t.id).map((e) => [e.id, e]));
  const players: FormationPlayer[] = saved.players.map((p) => {
    const e = entries.get(p.registrationId);
    return {
      id: p.registrationId,
      position: p.position,
      positions: e?.positions.length ? e.positions : [p.position],
      score: p.score,
      memberId: p.memberId,
      name: p.name,
      shortName: shortName(p.name),
      shirtNumber: p.shirtNumber,
      isLead: p.isLead,
      isGuest: p.isGuest,
    };
  });
  const ids = players.map((p) => p.id);
  const stored = reconcile(readLineup(row.team.formation), ids);
  const by = row.team.formationBy ? db.select({ name: members.displayName }).from(members).where(eq(members.id, row.team.formationBy)).get() : null;
  return {
    teamId,
    tournamentId: row.t.id,
    status: row.t.status,
    startsAt: row.t.startsAt,
    color: row.team.color,
    shareId,
    version: row.team.formationVersion,
    isProposal: !stored,
    lineup: stored ?? proposeLineup(players),
    players,
    updatedBy: by?.name ?? null,
    updatedAt: row.team.formationAt,
    siblings: db
      .select({ id: teams.id, color: teams.color })
      .from(teams)
      .where(eq(teams.tournamentId, row.t.id))
      .orderBy(asc(teams.idx))
      .all(),
  };
}

export function teamIdByShareId(shareId: string): number | null {
  return getDb().select({ id: teams.id }).from(teams).where(eq(teams.shareId, shareId)).get()?.id ?? null;
}

/** ADMIN always; a LEAD only for a team they play in. Only while the tournament runs. */
export function canEditFormation(me: Pick<Member, "id" | "role">, f: Pick<TeamFormation, "status" | "players">) {
  if (!FORMATION_EDITABLE.includes(f.status)) return false;
  return me.role === "ADMIN" || (me.role === "LEAD" && f.players.some((p) => p.memberId === me.id));
}
