"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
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
import {
  changeTemplate,
  fitsSlot,
  moveInLineup as move,
  type MoveTarget,
  PITCH_SIZE,
  pitchIds,
  placed,
  proposeLineup,
  slotsOf,
  TEMPLATE_IDS,
  type Lineup,
  type LineupPlayer,
  type TemplateId,
} from "@/domain/formation";
import { saveFormation } from "@/server/actions/formations";
import { CompactCard, EmptySlot, Pitch, PitchSpot, type CompactPlayer } from "./Pitch";
import { FormError } from "./FormError";
import { usePlayerFlyIn } from "./PlayerFlyIn";

export type BoardPlayer = LineupPlayer & {
  memberId: number | null;
  name: string;
  shortName: string;
  shirtNumber: number | null;
  isLead: boolean;
  isGuest: boolean;
};

/** What a player was dropped on. */
type Target = MoveTarget;

const preferSpecific: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const list = hits.length ? hits : rectIntersection(args);
  const specific = list.filter((c) => c.id !== "pitch" && c.id !== "bench");
  return specific.length ? specific : list;
};

function parseTarget(id: string): Target | null {
  if (id === "bench") return { kind: "bench" };
  if (id.startsWith("slot:")) return { kind: "slot", i: Number(id.slice(5)) };
  if (id.startsWith("p:")) return { kind: "player", id: Number(id.slice(2)) };
  return null;
}

type Props = {
  teamId: number;
  players: BoardPlayer[];
  lineup: Lineup;
  version: number;
  isProposal: boolean;
  canEdit: boolean;
};

export function FormationBoard({ teamId, players, lineup: saved, version, isProposal, canEdit }: Props) {
  const t = useTranslations("formation");
  const [editing, setEditing] = useState(false);
  const [lineup, setLineup] = useState(saved);
  const [selected, setSelected] = useState<number | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const pitchRef = useRef<HTMLDivElement>(null);
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );

  // A new saved version from the server (after a save) resets the board.
  const [lastSaved, setLastSaved] = useState(saved);
  if (saved !== lastSaved) {
    setLastSaved(saved);
    setLineup(saved);
  }

  const shown = editing ? lineup : saved;
  const dirty = JSON.stringify(lineup) !== JSON.stringify(saved);
  const slots = slotsOf(shown.template);
  const spots = placed(shown);
  const onPitch = pitchIds(shown).length;

  const apply = (id: number, target: Target) => {
    const next = move(lineup, id, target);
    if (next) setLineup(next);
    setSelected(null);
  };

  const card = (id: number, slot?: number): CompactPlayer & { warn?: string } => {
    const p = byId.get(id)!;
    const s = slot !== undefined ? slots[slot] : undefined;
    return {
      shortName: p.shortName,
      name: p.name,
      shirtNumber: p.shirtNumber,
      score: p.score,
      label: s && fitsSlot(s, p) ? s.label : p.position,
      isLead: p.isLead,
      isGuest: p.isGuest,
      warn: s && !fitsSlot(s, p) ? t("misfit", { slot: s.label }) : undefined,
    };
  };

  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null);
    const id = Number(String(e.active.id).slice(2));
    if (!e.over) return;
    const over = String(e.over.id);
    if (over === "pitch") {
      const r = pitchRef.current?.getBoundingClientRect();
      const a = e.active.rect.current.translated;
      if (!r || !a) return;
      apply(id, { kind: "pitch", x: (a.left + a.width / 2 - r.left) / r.width, y: (a.top + a.height / 2 - r.top) / r.height });
      return;
    }
    const target = parseTarget(over);
    if (target) apply(id, target);
  };

  const save = (value: Lineup | null) =>
    start(async () => {
      const res = await saveFormation(teamId, version, value);
      setError(res.error);
      if (res.ok) {
        setEditing(false);
        setSelected(null);
      }
    });

  // custom formation: tap a player, then tap an empty spot of the pitch
  const tapPitch = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!editing || selected === null || shown.template !== "custom" || (e.target as HTMLElement).closest("button")) return;
    const r = pitchRef.current?.getBoundingClientRect();
    if (!r) return;
    apply(selected, { kind: "pitch", x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
  };

  const board = (
    <div className="space-y-3">
      <PitchArea editing={editing} custom={shown.template === "custom"} pitchRef={pitchRef} onClick={tapPitch}>
        {slots.map((s, i) =>
          shown.slots[i] === null ? (
            <PitchSpot key={`s${i}`} x={s.x} y={s.y}>
              {editing ? (
                <SlotDrop id={`slot:${i}`} onTap={() => selected !== null && apply(selected, { kind: "slot", i })}>
                  {(over) => <EmptySlot label={s.label} active={over || selected !== null} />}
                </SlotDrop>
              ) : (
                <EmptySlot label={s.label} />
              )}
            </PitchSpot>
          ) : null,
        )}
        {spots.map((sp) => (
          <PitchSpot key={sp.id} x={sp.x} y={sp.y} className={dragging === sp.id ? "opacity-30" : ""}>
            {editing ? (
              <EditableCard
                id={sp.id}
                dropId={sp.slot !== undefined ? `slot:${sp.slot}` : `p:${sp.id}`}
                memberId={byId.get(sp.id)!.memberId}
                selected={selected === sp.id}
                picking={selected !== null && selected !== sp.id}
                onPick={() => setSelected(selected === sp.id ? null : sp.id)}
                onTarget={() => selected !== null && apply(selected, { kind: "player", id: sp.id })}
                pickLabel={t("pick")}
                p={card(sp.id, sp.slot)}
              />
            ) : (
              <ViewCard p={card(sp.id, sp.slot)} memberId={byId.get(sp.id)!.memberId} warn={card(sp.id, sp.slot).warn} />
            )}
          </PitchSpot>
        ))}
      </PitchArea>

      <BenchArea editing={editing} onTap={() => selected !== null && apply(selected, { kind: "bench" })} label={t("bench", { count: shown.bench.length })} empty={t("benchEmpty")}>
        {shown.bench.map((id) =>
          editing ? (
            <EditableCard
              key={id}
              id={id}
              dropId={`p:${id}`}
              memberId={byId.get(id)!.memberId}
              selected={selected === id}
              picking={selected !== null && selected !== id}
              dimmed={dragging === id}
              onPick={() => setSelected(selected === id ? null : id)}
              onTarget={() => selected !== null && apply(selected, { kind: "player", id })}
              pickLabel={t("pick")}
              p={card(id)}
            />
          ) : (
            <ViewCard key={id} p={card(id)} memberId={byId.get(id)!.memberId} />
          ),
        )}
      </BenchArea>
    </div>
  );

  return (
    <div className="space-y-3">
      {editing && (
        <div className="space-y-2 rounded-xl border border-pitch-200 bg-pitch-50 p-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="space-y-1 text-sm">
              <span className="block font-medium">{t("template")}</span>
              <select
                className="input w-auto"
                value={lineup.template}
                onChange={(e) => setLineup(changeTemplate(lineup, e.target.value as TemplateId, players))}
              >
                {TEMPLATE_IDS.map((id) => (
                  <option key={id} value={id}>{id === "custom" ? t("custom") : id}</option>
                ))}
              </select>
            </label>
            <button type="button" className="btn-secondary" onClick={() => setLineup(proposeLineup(players))}>
              {t("auto")}
            </button>
          </div>
          <p className="text-xs text-slate-600">{lineup.template === "custom" ? t("hintCustom") : t("hint")}</p>
          {onPitch < Math.min(PITCH_SIZE, players.length) && <p className="text-xs text-amber-800">{t("notFull", { n: onPitch })}</p>}
        </div>
      )}

      {editing ? (
        <DndContext
          sensors={sensors}
          collisionDetection={preferSpecific}
          onDragStart={(e) => {
            setDragging(Number(String(e.active.id).slice(2)));
            setSelected(null);
          }}
          onDragCancel={() => setDragging(null)}
          onDragEnd={onDragEnd}
        >
          {board}
          <DragOverlay dropAnimation={null}>{dragging !== null ? <CompactCard p={card(dragging)} highlight /> : null}</DragOverlay>
        </DndContext>
      ) : (
        board
      )}

      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          {editing ? (
            <>
              <button type="button" className="btn" disabled={pending || (!dirty && !isProposal)} onClick={() => save(lineup)}>
                {t("save")}
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={pending}
                onClick={() => {
                  setLineup(saved);
                  setEditing(false);
                  setSelected(null);
                  setError(undefined);
                }}
              >
                {t("cancel")}
              </button>
              {!isProposal && (
                <button
                  type="button"
                  className="ml-auto text-sm text-slate-600 underline"
                  disabled={pending}
                  onClick={() => window.confirm(t("resetConfirm")) && save(null)}
                >
                  {t("reset")}
                </button>
              )}
            </>
          ) : (
            <button type="button" className="btn" onClick={() => setEditing(true)}>
              {t("edit")}
            </button>
          )}
        </div>
      )}
      <FormError code={error} />
    </div>
  );
}

function PitchArea({
  editing,
  custom,
  pitchRef,
  onClick,
  children,
}: {
  editing: boolean;
  custom: boolean;
  pitchRef: React.RefObject<HTMLDivElement | null>;
  onClick: (e: React.MouseEvent<HTMLDivElement>) => void;
  children: React.ReactNode;
}) {
  const drop = useDroppable({ id: "pitch", disabled: !editing || !custom });
  return (
    <div ref={drop.setNodeRef} className="mx-auto max-w-sm" onClick={onClick}>
      <Pitch innerRef={pitchRef} className={drop.isOver ? "ring-4 ring-yellow-300" : ""}>
        {children}
      </Pitch>
    </div>
  );
}

function BenchArea({ editing, onTap, label, empty, children }: { editing: boolean; onTap: () => void; label: string; empty: string; children: React.ReactNode[] }) {
  const drop = useDroppable({ id: "bench", disabled: !editing });
  return (
    <div
      ref={drop.setNodeRef}
      onClick={(e) => e.target === e.currentTarget && onTap()}
      className={`mx-auto max-w-sm rounded-xl border-2 border-dashed p-2 ${drop.isOver ? "border-pitch-600 bg-pitch-50" : "border-slate-300 bg-slate-50"}`}
    >
      <p className="pb-1 text-xs font-medium text-slate-500" onClick={onTap}>{label}</p>
      <div className="flex min-h-[4.5rem] flex-wrap gap-2" onClick={(e) => e.target === e.currentTarget && onTap()}>
        {children.length ? children : <p className="self-center text-xs text-slate-400">{empty}</p>}
      </div>
    </div>
  );
}

function SlotDrop({ id, onTap, children }: { id: string; onTap: () => void; children: (over: boolean) => React.ReactNode }) {
  const drop = useDroppable({ id });
  return (
    <button type="button" ref={drop.setNodeRef} onClick={onTap} className="block">
      {children(drop.isOver)}
    </button>
  );
}

/** Read-only card: opens the player's profile (members only, when a profile layer is available). */
function ViewCard({ p, memberId, warn }: { p: CompactPlayer; memberId: number | null; warn?: string }) {
  const flyIn = usePlayerFlyIn();
  if (!flyIn || memberId === null) return <CompactCard p={p} warn={warn} />;
  return (
    <button type="button" onClick={() => flyIn.open(memberId, p.name)} aria-label={p.name} className="block rounded-lg transition hover:scale-105">
      <CompactCard p={p} warn={warn} />
    </button>
  );
}

/**
 * Card in edit mode: drag it anywhere; tap it to open the profile, or tap ⇄ to pick it for a
 * move and then tap the target. While a player is picked, tapping a card moves there.
 */
function EditableCard({
  id,
  dropId,
  p,
  memberId,
  selected,
  picking,
  dimmed,
  onPick,
  onTarget,
  pickLabel,
}: {
  id: number;
  dropId: string;
  p: CompactPlayer & { warn?: string };
  memberId: number | null;
  selected: boolean;
  /** Some player is picked for a tap move. */
  picking: boolean;
  dimmed?: boolean;
  onPick: () => void;
  onTarget: () => void;
  pickLabel: string;
}) {
  const drag = useDraggable({ id: `d:${id}` });
  const drop = useDroppable({ id: dropId });
  const flyIn = usePlayerFlyIn();
  return (
    <div
      ref={(el) => {
        drag.setNodeRef(el);
        drop.setNodeRef(el);
      }}
      {...drag.attributes}
      {...drag.listeners}
      className={`relative touch-none rounded-lg ${dimmed ? "opacity-30" : ""} ${drop.isOver ? "scale-110 ring-2 ring-yellow-300" : ""}`}
    >
      <button
        type="button"
        className="block rounded-lg"
        aria-label={p.name}
        onClick={() => {
          if (picking) onTarget();
          else if (flyIn && memberId !== null) flyIn.open(memberId, p.name);
          else onPick();
        }}
      >
        <CompactCard p={p} warn={p.warn} highlight={selected} />
      </button>
      <button
        type="button"
        onClick={onPick}
        aria-pressed={selected}
        aria-label={`${pickLabel}: ${p.name}`}
        className={`absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold shadow ring-1 ${
          selected ? "bg-yellow-300 text-slate-900 ring-yellow-500" : "bg-white text-slate-700 ring-slate-300 hover:bg-slate-100"
        }`}
      >
        ⇄
      </button>
    </div>
  );
}
