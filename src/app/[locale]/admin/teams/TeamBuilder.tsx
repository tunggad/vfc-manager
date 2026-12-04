"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
} from "@dnd-kit/core";
import { useTranslations } from "next-intl";
import type { TeamColor } from "@/db/schema";
import { GROUPS, TEAM_SIZE_WARNING, type Assignment } from "@/domain/balancer";
import { POSITION_LABEL } from "@/domain/positions";
import { evaluateTeams, generateTeams, saveTeams, stepBack, type ProposalView } from "@/server/actions/teams";
import type { BuilderPlayer, PublicStats } from "@/server/teams";
import { ActionButton } from "@/components/ActionButton";
import { FormError } from "@/components/FormError";
import { COLORS, COLOR_STYLE } from "@/components/teamColors";
import { TeamMetrics } from "@/components/TeamMetrics";
import { PlayerFlyInTrigger } from "@/components/PlayerFlyIn";
import { GroupChip } from "@/components/groupColors";

export type InitialTeam = { color: TeamColor; players: Assignment[] };
type Team = InitialTeam;
type Stats = { stats: PublicStats[]; cost: number };

const spreadOf = (stats: PublicStats[]) => {
  const p = stats.map((s) => s.powerPer8);
  return p.length ? Math.max(...p) - Math.min(...p) : 0;
};
const fmt = (n: number) => n.toFixed(1);
const rangeOf = (xs: number[]) => (xs.length ? Math.max(...xs) - Math.min(...xs) : 0);
const avgOf = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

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

  /** Swaps two players of different teams (or a team and the unassigned pool). */
  function swap(first: number, second: number) {
    const a = teamOf(first);
    const b = teamOf(second);
    if (a === b) return;
    const next = teams.map((team) => ({ ...team, players: team.players.slice() }));
    const slotA = a >= 0 ? next[a].players.findIndex((x) => x.playerId === first) : -1;
    const slotB = b >= 0 ? next[b].players.findIndex((x) => x.playerId === second) : -1;
    const asg = (pid: number, from: number, slot: number) =>
      from >= 0 ? next[from].players[slot] : { playerId: pid, position: byId.get(pid)!.positions[0] };
    const one = asg(first, a, slotA);
    const other = asg(second, b, slotB);
    // If one of them came from the unassigned pool, the other one simply goes there.
    if (a >= 0) next[a].players[slotA] = other;
    if (b >= 0) next[b].players[slotB] = one;
    setSelected(null);
    change(next);
  }

  /** Moves a player into a team (keeping their position). */
  function moveTo(id: number, target: number) {
    const from = teamOf(id);
    if (from === target) return;
    const next = teams.map((team) => ({ ...team, players: team.players.filter((x) => x.playerId !== id) }));
    const asg = from >= 0 ? teams[from].players.find((x) => x.playerId === id)! : unassigned.find((x) => x.playerId === id)!;
    next[target].players.push(asg);
    setSelected(null);
    change(next);
  }

  /** Tap one player, then another: they swap. Tap the same player again to cancel. */
  function tapPlayer(id: number) {
    if (selected === null || selected === id) return setSelected(selected === id ? null : id);
    if (teamOf(selected) === teamOf(id)) return setSelected(id);
    swap(selected, id);
  }

  // Drag and drop: drop on a player to swap, on a team to move, on the pool to take out.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Long press on phones, so normal scrolling still works.
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );
  const dndId = useId();
  const [dragging, setDragging] = useState<number | null>(null);
  // The "take out of team" bar is position: fixed. dnd-kit shifts droppable rects when the page
  // auto-scrolls, which is wrong for fixed elements, so that bar is hit-tested by hand.
  const outBar = useRef<HTMLDivElement>(null);
  const [overOutBar, setOverOutBar] = useState(false);
  useEffect(() => {
    if (dragging === null) return;
    const inBar = (x: number, y: number) => {
      const r = outBar.current?.getBoundingClientRect();
      return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };
    const track = (x: number, y: number) => setOverOutBar(inBar(x, y));
    const onPointer = (e: PointerEvent) => track(e.clientX, e.clientY);
    const onTouch = (e: TouchEvent) => e.touches[0] && track(e.touches[0].clientX, e.touches[0].clientY);
    window.addEventListener("pointermove", onPointer);
    window.addEventListener("touchmove", onTouch);
    return () => {
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("touchmove", onTouch);
      setOverOutBar(false);
    };
  }, [dragging]);

  function onDragEnd(e: DragEndEvent) {
    setDragging(null);
    const id = e.active.data.current?.playerId as number | undefined;
    if (id !== undefined && overOutBar && teamOf(id) >= 0) return unassign(id);
    const over = e.over?.data.current as { playerId?: number; team?: number } | undefined;
    if (id === undefined || !over) return;
    if (over.playerId !== undefined) {
      if (over.playerId !== id) swap(id, over.playerId);
    } else if (over.team === -1) {
      if (teamOf(id) >= 0) unassign(id);
    } else if (over.team !== undefined) moveTo(id, over.team);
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
    return (
      <PlayerRow
        key={p.id}
        player={p}
        assignment={a}
        teamIdx={teamIdx}
        selected={selected}
        onTap={tapPlayer}
        onToggle={togglePosition}
        onUnassign={unassign}
      />
    );
  };
  const avgDef = avgOf(stats?.stats.map((x) => x.defense) ?? []);
  const avgOff = avgOf(stats?.stats.map((x) => x.offense) ?? []);
  // "Play together" groups whose players ended up in different teams.
  const splitGroups = [...new Set(players.flatMap((p) => (p.group ? [p.group.id] : [])))]
    .filter((g) => new Set(players.filter((p) => p.group?.id === g).map((p) => teamOf(p.id))).size > 1)
    .map((g) => players.find((p) => p.group?.id === g)!.group!.label)
    .sort();
  const hasGroups = players.some((p) => p.group);
  const avgPower = avgOf(stats?.stats.map((x) => x.powerPer8) ?? []);
  const metricLabels = {
    power: t("power"),
    defense: t("defense"),
    offense: t("offense"),
    defenseShort: t("defenseShort"),
    offenseShort: t("offenseShort"),
    morale: { title: t("morale"), short: t("moraleShort"), good: t("moraleGood"), ok: t("moraleOk"), low: t("moraleLow"), none: t("moraleNone") },
  };
  const draggedPlayer = dragging === null ? undefined : byId.get(dragging);
  const draggedTeam = dragging === null ? -2 : teamOf(dragging);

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
        <DndContext
          id={dndId}
          sensors={sensors}
          collisionDetection={playersFirst}
          onDragStart={(e) => {
            setSelected(null);
            setDragging((e.active.data.current?.playerId as number) ?? null);
          }}
          onDragCancel={() => setDragging(null)}
          onDragEnd={onDragEnd}
        >
          <div className="z-[5] flex md:sticky md:top-16 flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-slate-200 bg-white/95 px-4 py-2 text-sm shadow-sm backdrop-blur">
            {stats && (
              <span>
                {t("spread")}: <strong className="tabular-nums">{fmt(spreadOf(stats.stats))}</strong>
              </span>
            )}
            {stats && (
              <span>
                {t("defense")} Δ <strong className="tabular-nums">{fmt(rangeOf(stats.stats.map((x) => x.defense)))}</strong> · {t("offense")} Δ{" "}
                <strong className="tabular-nums">{fmt(rangeOf(stats.stats.map((x) => x.offense)))}</strong>
              </span>
            )}
            {hasGroups && (
              <span className={splitGroups.length ? "font-medium text-amber-800" : "text-slate-500"}>
                {splitGroups.length ? `⚠ ${t("groupsSplit", { groups: splitGroups.join(", ") })}` : t("groupsKept")}
              </span>
            )}
            {!enoughLeads && <span className="text-slate-500">{t("fewLeads", { leads: leadCount, teams: teams.length })}</span>}
            <span className="text-slate-500" aria-live="polite">
              {evaluating ? t("calculating") : selected !== null ? t("selectHint") : dirty ? t("unsaved") : notice ?? ""}
            </span>
            <div className="ml-auto flex flex-wrap gap-2">
              {status !== "PUBLISHED" && (
                <button type="button" className="btn-secondary" onClick={() => save(false)} disabled={pending || !canSave}>
                  {t("saveDraft")}
                </button>
              )}
              <button type="button" className="btn px-3 py-1.5 text-sm" onClick={() => save(true)} disabled={pending || !canSave}>
                {status === "PUBLISHED" && !dirty ? t("republish") : t("publish")}
              </button>
            </div>
          </div>

          {unassigned.length > 0 ? (
            <DropZone team={-1} className="card space-y-2 border-amber-300 bg-amber-50" overClassName="ring-2 ring-amber-500">
              <h2 className="font-semibold">{t("unassigned", { count: unassigned.length })}</h2>
              <p className="text-sm text-slate-600">{t("unassignedHint")}</p>
              <ul className="grid gap-1 sm:grid-cols-2">{unassigned.map((a) => playerRow(a, -1))}</ul>
            </DropZone>
          ) : (
            draggedTeam >= 0 && (
              // Fixed bar, so the page does not shift while dragging.
              <div
                ref={outBar}
                className={`fixed inset-x-0 bottom-0 z-40 border-t-2 border-dashed border-amber-400 px-4 py-5 text-center text-sm font-medium text-amber-900 shadow-lg ${overOutBar ? "bg-amber-200" : "bg-amber-50/95"}`}
              >
                {t("dropToUnassign")}
              </div>
            )
          )}

          <p className="text-sm text-slate-500">{t("dragHint")}</p>
          <p className="text-sm text-slate-500">{t("linesHint")}</p>
          {hasGroups && <p className="text-sm text-slate-500">{t("groupsIntro")}</p>}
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
                <DropZone
                  key={idx}
                  team={idx}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-shadow"
                  overClassName={draggedTeam !== idx ? "ring-4 ring-pitch-600/60" : ""}
                >
                  <div className={`flex items-center justify-between gap-2 px-3 py-2 ${style.strip} ${style.text}`}>
                    {/* The visible name sets the width; a transparent native select on top opens the color list. */}
                    <h2 className="relative min-w-0 rounded-md px-1 -ml-1 font-semibold hover:bg-black/10 has-[select:focus-visible]:ring-2 has-[select:focus-visible]:ring-current">
                      <span aria-hidden className="pointer-events-none whitespace-nowrap">
                        {t("teamName", { color: tc(team.color) })} <span className="text-xs">▾</span>
                      </span>
                      <select
                        value={team.color}
                        onChange={(e) => setColor(idx, e.target.value as TeamColor)}
                        aria-label={t("color")}
                        title={t("color")}
                        className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
                      >
                        {COLORS.map((c) => {
                          const owner = teams.findIndex((other) => other.color === c);
                          return (
                            <option key={c} value={c}>
                              {t("teamName", { color: tc(c) })}
                              {owner >= 0 && owner !== idx ? ` ⇄ ${t("swapsWith", { color: tc(team.color) })}` : ""}
                            </option>
                          );
                        })}
                      </select>
                    </h2>
                    {s && (
                      <span className="whitespace-nowrap text-xs opacity-90">
                        {t("playersN", { count: s.size })} · Ø {fmt(s.avgTotal)}
                      </span>
                    )}
                  </div>
                  <div className="space-y-2 p-3">
                    {s && (
                      <TeamMetrics
                        power={{ value: s.powerPer8, avg: avgPower }}
                        morale={s.morale}
                        defense={{ value: s.defense, avg: avgDef }}
                        offense={{ value: s.offense, avg: avgOff }}
                        labels={metricLabels}
                      />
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
                      <button type="button" onClick={() => moveTo(selected, idx)} className="btn-secondary w-full border-dashed">
                        {t("moveHere")}
                      </button>
                    )}
                  </div>
                </DropZone>
              );
            })}
          </div>
          <DragOverlay dropAnimation={null}>
            {draggedPlayer && (
              <div className="flex cursor-grabbing items-center gap-2 rounded-md border border-slate-300 bg-white px-2 py-1 shadow-lg">
                <span className="font-medium">{draggedPlayer.name}</span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
                  {POSITION_LABEL[(teams[draggedTeam]?.players.find((x) => x.playerId === dragging)?.position) ?? draggedPlayer.positions[0]]}
                </span>
              </div>
            )}
          </DragOverlay>
        </DndContext>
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

/** Prefer a player under the pointer (swap) over the team around it (move). */
const playersFirst: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const list = hits.length ? hits : rectIntersection(args);
  const players = list.filter((c) => String(c.id).startsWith("p-"));
  return players.length ? players : list;
};

function DropZone({
  team,
  className,
  overClassName,
  children,
}: {
  team: number;
  className: string;
  overClassName: string;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `t-${team}`, data: { team } });
  return (
    <section ref={setNodeRef} className={`${className} ${isOver ? overClassName : ""}`}>
      {children}
    </section>
  );
}

function PlayerRow({
  player: p,
  assignment: a,
  teamIdx,
  selected,
  onTap,
  onToggle,
  onUnassign,
}: {
  player: BuilderPlayer;
  assignment: Assignment;
  teamIdx: number;
  selected: number | null;
  onTap: (id: number) => void;
  onToggle: (id: number) => void;
  onUnassign: (id: number) => void;
}) {
  const t = useTranslations("teams");
  const tw = useTranslations("week");
  const drag = useDraggable({ id: `p-${p.id}`, data: { playerId: p.id } });
  const drop = useDroppable({ id: `p-${p.id}`, data: { playerId: p.id, team: teamIdx } });
  const score = p.scores[a.position];
  const isSel = selected === p.id;
  const secondary = a.position !== p.positions[0];
  const swapTarget = drop.isOver && !drag.isDragging;
  // The name starts a drag with mouse or touch, but Enter/Space keep tapping it; the ⠿ handle is the keyboard drag.
  const pointerListeners = Object.fromEntries(Object.entries(drag.listeners ?? {}).filter(([k]) => k !== "onKeyDown"));
  return (
    <li
      ref={(el) => {
        drag.setNodeRef(el);
        drop.setNodeRef(el);
      }}
      className={`flex select-none items-center gap-2 rounded-md px-1.5 py-1 [-webkit-touch-callout:none] ${
        drag.isDragging
          ? "opacity-40"
          : swapTarget
            ? "bg-pitch-50 ring-2 ring-pitch-600"
            : isSel
              ? "bg-amber-100 ring-2 ring-amber-400"
              : selected !== null
                ? "hover:bg-slate-100"
                : ""
      }`}
    >
      <span
        {...drag.listeners}
        {...drag.attributes}
        aria-label={t("dragHandle", { name: p.name })}
        className="shrink-0 cursor-grab touch-none px-0.5 text-slate-400 hover:text-slate-600 active:cursor-grabbing"
      >
        ⠿
      </span>
      <button
        type="button"
        {...pointerListeners}
        onClick={() => onTap(p.id)}
        className="flex min-w-0 flex-1 cursor-grab items-center gap-1 text-left active:cursor-grabbing"
        aria-pressed={isSel}
      >
        <span className="truncate">{p.name}</span>
        {p.shirtNumber !== null && <span className="text-xs text-slate-400">#{p.shirtNumber}</span>}
        {p.isLead && <span className="rounded bg-pitch-100 px-1 text-[10px] font-semibold text-pitch-700">LEAD</span>}
        {p.isGuest && <span className="rounded bg-sky-100 px-1 text-[10px] text-sky-800">{tw("guest")}</span>}
        {p.group && <GroupChip label={p.group.label} color={p.group.color} className="shrink-0 text-[10px]" title={t("groupTitle")} />}
      </button>
      <button
        type="button"
        onClick={() => teamIdx >= 0 && p.positions.length > 1 && onToggle(p.id)}
        disabled={teamIdx < 0 || p.positions.length < 2}
        title={p.positions.length > 1 ? t("switchPosition") : undefined}
        className={`shrink-0 rounded px-1.5 py-0.5 text-xs font-medium ${secondary ? "bg-amber-100 text-amber-900" : "bg-slate-100 text-slate-700"} ${p.positions.length > 1 && teamIdx >= 0 ? "hover:bg-slate-200" : ""}`}
      >
        {POSITION_LABEL[a.position]}
        {p.positions.length > 1 && <span aria-hidden> ⇄</span>}
      </button>
      {p.memberId !== null ? (
        <PlayerFlyInTrigger
          id={p.memberId}
          name={p.name}
          title={t("openProfile", { name: p.name })}
          className="w-9 shrink-0 rounded text-right text-sm tabular-nums text-slate-700 underline decoration-slate-300 decoration-dotted underline-offset-2 hover:bg-slate-100 hover:text-pitch-700"
        >
          {score !== undefined ? fmt(score) : "–"}
        </PlayerFlyInTrigger>
      ) : (
        <span className="w-9 shrink-0 text-right text-sm tabular-nums text-slate-600">{score !== undefined ? fmt(score) : "–"}</span>
      )}
      {teamIdx >= 0 && isSel && (
        <button type="button" onClick={() => onUnassign(p.id)} className="shrink-0 text-xs text-slate-500 underline" title={t("unassign")}>
          ✕
        </button>
      )}
    </li>
  );
}
