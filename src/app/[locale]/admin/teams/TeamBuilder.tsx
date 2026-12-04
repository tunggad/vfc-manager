"use client";

import { useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import type { TeamColor } from "@/db/schema";
import { GROUPS, TEAM_SIZE_WARNING, type Assignment } from "@/domain/balancer";
import { POSITION_LABEL } from "@/domain/positions";
import { evaluateTeams, generateTeams, saveTeams, stepBack, type ProposalView } from "@/server/actions/teams";
import type { BuilderPlayer, PublicStats } from "@/server/teams";
import { ActionButton } from "@/components/ActionButton";
import { FormError } from "@/components/FormError";
import { COLORS, COLOR_STYLE } from "@/components/teamColors";

export type InitialTeam = { color: TeamColor; players: Assignment[] };
type Team = InitialTeam;
type Stats = { stats: PublicStats[]; cost: number };

const spreadOf = (stats: PublicStats[]) => {
  const p = stats.map((s) => s.powerPer8);
  return p.length ? Math.max(...p) - Math.min(...p) : 0;
};
const fmt = (n: number) => n.toFixed(1);

export function TeamBuilder({
  tournamentId,
  status,
  players,
  suggested,
  initialTeams,
  initialStats,
}: {
  tournamentId: number;
  status: "OPEN" | "DRAFT" | "PUBLISHED";
  players: BuilderPlayer[];
  suggested: number;
  initialTeams: InitialTeam[];
  initialStats: Stats | null;
}) {
  const t = useTranslations("teams");
  const tc = useTranslations("colors");
  const tw = useTranslations("week");
  const byId = new Map(players.map((p) => [p.id, p]));

  const [teams, setTeams] = useState<Team[]>(initialTeams);
  const [stats, setStats] = useState<Stats | null>(initialStats);
  const [k, setK] = useState(initialTeams.length || suggested);
  const [proposals, setProposals] = useState<ProposalView[] | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [evaluating, setEvaluating] = useState(false);
  const [pending, start] = useTransition();
  const req = useRef(0);

  const placed = new Set(teams.flatMap((team) => team.players.map((a) => a.playerId)));
  const unassigned: Assignment[] = players
    .filter((p) => !placed.has(p.id))
    .map((p) => ({ playerId: p.id, position: p.positions[0] }));
  const teamOf = (id: number) => teams.findIndex((team) => team.players.some((a) => a.playerId === id));

  function reevaluate(next: Team[]) {
    const id = ++req.current;
    setEvaluating(true);
    evaluateTeams(tournamentId, next.map((team) => team.players)).then((r) => {
      if (id !== req.current) return;
      setEvaluating(false);
      if (r.ok) setStats({ stats: r.stats, cost: r.cost });
      else setError(r.error);
    });
  }

  function change(next: Team[]) {
    setTeams(next);
    setDirty(true);
    setNotice(undefined);
    setError(undefined);
    reevaluate(next);
  }

  function load(list: ProposalView[], i: number) {
    const keep = teams.length === list[i].teams.length;
    setTeams(list[i].teams.map((players, idx) => ({ color: keep ? teams[idx].color : COLORS[idx], players })));
    setStats({ stats: list[i].stats, cost: list[i].cost });
    setActive(i);
    setSelected(null);
    setDirty(true);
    setNotice(undefined);
  }

  function generate() {
    setError(undefined);
    start(async () => {
      const r = await generateTeams(tournamentId, k, Math.floor(Math.random() * 2 ** 31));
      if (!r.ok) return setError(r.error);
      req.current++; // ignore a pending evaluation of the old teams
      setEvaluating(false);
      setProposals(r.proposals);
      if (r.proposals.length) load(r.proposals, 0);
    });
  }

  /** Tap one player, then another: they swap. Tap the same player again to cancel. */
  function tapPlayer(id: number) {
    if (selected === null || selected === id) return setSelected(selected === id ? null : id);
    const a = teamOf(selected);
    const b = teamOf(id);
    if (a === b) return setSelected(id);
    const next = teams.map((team) => ({ ...team, players: team.players.slice() }));
    const slotA = a >= 0 ? next[a].players.findIndex((x) => x.playerId === selected) : -1;
    const slotB = b >= 0 ? next[b].players.findIndex((x) => x.playerId === id) : -1;
    const asg = (pid: number, from: number, slot: number) =>
      from >= 0 ? next[from].players[slot] : { playerId: pid, position: byId.get(pid)!.positions[0] };
    const sel = asg(selected, a, slotA);
    const other = asg(id, b, slotB);
    // If one of them came from the unassigned pool, the other one simply goes there.
    if (a >= 0) next[a].players[slotA] = other;
    if (b >= 0) next[b].players[slotB] = sel;
    setSelected(null);
    change(next);
  }

  function moveTo(target: number) {
    if (selected === null) return;
    const from = teamOf(selected);
    const next = teams.map((team) => ({ ...team, players: team.players.filter((x) => x.playerId !== selected) }));
    const asg = from >= 0 ? teams[from].players.find((x) => x.playerId === selected)! : unassigned.find((x) => x.playerId === selected)!;
    next[target].players.push(asg);
    setSelected(null);
    change(next);
  }

  function unassign(id: number) {
    change(teams.map((team) => ({ ...team, players: team.players.filter((x) => x.playerId !== id) })));
    setSelected(null);
  }

  function togglePosition(id: number) {
    const p = byId.get(id)!;
    change(
      teams.map((team) => ({
        ...team,
        players: team.players.map((x) =>
          x.playerId === id ? { ...x, position: p.positions.find((q) => q !== x.position) ?? x.position } : x,
        ),
      })),
    );
  }

  function setColor(idx: number, color: TeamColor) {
    const owner = teams.findIndex((team) => team.color === color);
    const next = teams.map((team, i) =>
      i === idx ? { ...team, color } : i === owner ? { ...team, color: teams[idx].color } : team,
    );
    setTeams(next);
    setDirty(true);
    setNotice(undefined);
  }

  function save(publish: boolean) {
    if (publish && !window.confirm(t("publishConfirm"))) return;
    setError(undefined);
    start(async () => {
      const r = await saveTeams(tournamentId, { teams, publish });
      if (!r.ok) return setError(r.error);
      setDirty(false);
      setNotice(publish ? t("published") : t("saved"));
    });
  }

  const canSave = teams.length >= 2 && unassigned.length === 0 && teams.every((team) => team.players.length > 0);
  const selectedTeam = selected === null ? null : teamOf(selected);
  // Warn about a team without LEAD only when there are enough LEADs to fix it.
  const leadCount = players.filter((p) => p.isLead).length;
  const enoughLeads = leadCount >= teams.length;

  const playerRow = (a: Assignment, teamIdx: number) => {
    const p = byId.get(a.playerId);
    if (!p) return null;
    const score = p.scores[a.position];
    const isSel = selected === p.id;
    const secondary = a.position !== p.positions[0];
    return (
      <li
        key={p.id}
        className={`flex items-center gap-2 rounded-md px-1.5 py-1 ${isSel ? "bg-amber-100 ring-2 ring-amber-400" : selected !== null ? "hover:bg-slate-100" : ""}`}
      >
        <button type="button" onClick={() => tapPlayer(p.id)} className="flex min-w-0 flex-1 items-center gap-1 text-left" aria-pressed={isSel}>
          <span className="truncate">{p.name}</span>
          {p.shirtNumber !== null && <span className="text-xs text-slate-400">#{p.shirtNumber}</span>}
          {p.isLead && <span className="rounded bg-pitch-100 px-1 text-[10px] font-semibold text-pitch-700">LEAD</span>}
          {p.isGuest && <span className="rounded bg-sky-100 px-1 text-[10px] text-sky-800">{tw("guest")}</span>}
        </button>
        <button
          type="button"
          onClick={() => teamIdx >= 0 && p.positions.length > 1 && togglePosition(p.id)}
          disabled={teamIdx < 0 || p.positions.length < 2}
          title={p.positions.length > 1 ? t("switchPosition") : undefined}
          className={`shrink-0 rounded px-1.5 py-0.5 text-xs font-medium ${secondary ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-700"} ${p.positions.length > 1 && teamIdx >= 0 ? "hover:bg-slate-200" : ""}`}
        >
          {POSITION_LABEL[a.position]}
          {p.positions.length > 1 && <span aria-hidden> ⇄</span>}
        </button>
        <span className="w-8 shrink-0 text-right text-sm tabular-nums text-slate-600">{score !== undefined ? fmt(score) : "–"}</span>
        {teamIdx >= 0 && isSel && (
          <button type="button" onClick={() => unassign(p.id)} className="shrink-0 text-xs text-slate-500 underline" title={t("unassign")}>
            ✕
          </button>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-4">
      <section className="card space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">{t("numTeams")}</span>
            <select className="input w-auto" value={k} onChange={(e) => setK(Number(e.target.value))}>
              {[2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n}
                  {n === suggested ? ` (${t("suggested")})` : ""}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="btn" onClick={generate} disabled={pending || players.length < k * 2}>
            {proposals ? t("regenerate") : t("generate")}
          </button>
          <p className="text-sm text-slate-500">{t("playerCount", { count: players.length })}</p>
        </div>
        {proposals && proposals.length > 0 && (
          <div className="flex flex-wrap gap-2" role="tablist">
            {proposals.map((p, i) => (
              <button
                key={i}
                type="button"
                role="tab"
                aria-selected={active === i}
                onClick={() => load(proposals, i)}
                className={`rounded-lg border px-3 py-1.5 text-sm ${active === i ? "border-pitch-600 bg-pitch-50 font-semibold text-pitch-700" : "border-slate-300 bg-white hover:bg-slate-100"}`}
              >
                {t("proposal", { n: i + 1 })} · {t("spreadShort", { value: fmt(spreadOf(p.stats)) })}
              </button>
            ))}
          </div>
        )}
        <FormError code={error} />
      </section>

      {teams.length > 0 && (
        <>
          <div className="z-[5] flex md:sticky md:top-16 flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-slate-200 bg-white/95 px-4 py-2 text-sm shadow-sm backdrop-blur">
            {stats && (
              <span>
                {t("spread")}: <strong className="tabular-nums">{fmt(spreadOf(stats.stats))}</strong>
              </span>
            )}
            {!enoughLeads && <span className="text-slate-500">{t("fewLeads", { leads: leadCount, teams: teams.length })}</span>}
            <span className="text-slate-500" aria-live="polite">
              {evaluating ? t("calculating") : selected !== null ? t("selectHint") : dirty ? t("unsaved") : notice ?? ""}
            </span>
            <div className="ml-auto flex flex-wrap gap-2">
              <button type="button" className="btn-secondary" onClick={() => save(false)} disabled={pending || !canSave}>
                {t("saveDraft")}
              </button>
              <button type="button" className="btn px-3 py-1.5 text-sm" onClick={() => save(true)} disabled={pending || !canSave}>
                {status === "PUBLISHED" && !dirty ? t("republish") : t("publish")}
              </button>
            </div>
          </div>

          {unassigned.length > 0 && (
            <section className="card space-y-2 border-amber-300 bg-amber-50">
              <h2 className="font-semibold">{t("unassigned", { count: unassigned.length })}</h2>
              <p className="text-sm text-slate-600">{t("unassignedHint")}</p>
              <ul className="grid gap-1 sm:grid-cols-2">{unassigned.map((a) => playerRow(a, -1))}</ul>
            </section>
          )}

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {teams.map((team, idx) => {
              const s = stats?.stats[idx];
              const style = COLOR_STYLE[team.color];
              const warnings = [
                s && s.groups.GK === 0 && t("noGk"),
                s && s.leads === 0 && enoughLeads && t("noLead"),
                team.players.length < TEAM_SIZE_WARNING && t("small", { min: TEAM_SIZE_WARNING }),
              ].filter(Boolean) as string[];
              return (
                <section key={idx} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                  <div className={`flex items-center justify-between gap-2 px-3 py-2 ${style.strip} ${style.text}`}>
                    <h2 className="font-semibold">{t("teamName", { color: tc(team.color) })}</h2>
                    {s && (
                      <span className="text-sm">
                        {t("power")} <strong className="tabular-nums">{fmt(s.powerPer8)}</strong>
                      </span>
                    )}
                  </div>
                  <div className="space-y-2 p-3">
                    <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={t("color")}>
                      {COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          role="radio"
                          aria-checked={team.color === c}
                          aria-label={tc(c)}
                          title={tc(c)}
                          onClick={() => setColor(idx, c)}
                          className={`h-5 w-5 rounded-full border-2 ${COLOR_STYLE[c].swatch} ${team.color === c ? "ring-2 ring-pitch-600 ring-offset-1" : ""}`}
                        />
                      ))}
                    </div>
                    {s && (
                      <p className="text-xs text-slate-600">
                        {t("playersN", { count: s.size })} · Ø {fmt(s.avgTotal)}
                        {s.morale !== null && ` · ${t("morale")} ${fmt(s.morale)}`}
                      </p>
                    )}
                    {s && (
                      <p className="flex flex-wrap gap-1 text-[11px]">
                        {GROUPS.map((g) => (
                          <span key={g} className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
                            {t(`group.${g}`)} {s.groups[g]}
                          </span>
                        ))}
                      </p>
                    )}
                    {warnings.length > 0 && (
                      <ul className="text-xs text-amber-800">
                        {warnings.map((w) => (
                          <li key={w}>⚠ {w}</li>
                        ))}
                      </ul>
                    )}
                    <ul className="divide-y divide-slate-100">{team.players.map((a) => playerRow(a, idx))}</ul>
                    {selected !== null && selectedTeam !== idx && (
                      <button type="button" onClick={() => moveTo(idx)} className="btn-secondary w-full border-dashed">
                        {t("moveHere")}
                      </button>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}

      {(status === "DRAFT" || status === "PUBLISHED") && (
        <section className="card flex flex-wrap items-center gap-3">
          <p className="flex-1 text-sm text-slate-600">{status === "PUBLISHED" ? t("unpublishHint") : t("reopenHint")}</p>
          <ActionButton
            action={() => stepBack(tournamentId)}
            confirm={status === "PUBLISHED" ? t("unpublishConfirm") : t("reopenConfirm")}
          >
            {status === "PUBLISHED" ? t("unpublish") : t("reopen")}
          </ActionButton>
        </section>
      )}
    </div>
  );
}
