"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { groupAdd, groupRemove } from "@/server/actions/tournaments";
import { FormError } from "@/components/FormError";
import { GroupChip } from "@/components/groupColors";

type Person = { id: number; name: string; group?: { label: string; color: number } | null; removable?: boolean };

function useRun() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const run = (fn: () => Promise<{ error?: string }>) => start(async () => setError((await fn()).error));
  return { pending, error, run };
}

/** In my status box: who I want to play with, add someone, leave the group. */
export function TogetherPicker({
  myEntryId,
  group,
  members,
  candidates,
  canEdit,
  max,
}: {
  myEntryId: number;
  group: { label: string; color: number } | null;
  /** Other members of my group. */
  members: Person[];
  candidates: Person[];
  canEdit: boolean;
  max: number;
}) {
  const t = useTranslations("week");
  const { pending, error, run } = useRun();
  const [pick, setPick] = useState("");
  const full = members.length + 1 >= max;

  return (
    <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
      <p className="flex items-center gap-2 font-medium">
        {t("togetherTitle")} {group && <GroupChip label={group.label} color={group.color} />}
      </p>
      {members.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5 text-sm">
          {members.map((m) => (
            <li key={m.id} className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 ring-1 ring-slate-200">
              {m.name}
              {canEdit && m.removable && (
                <button type="button" disabled={pending} onClick={() => run(() => groupRemove(m.id))} className="text-slate-400 hover:text-red-700" aria-label={t("removeFromGroup", { name: m.name })}>
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">{t("togetherNone")}</p>
      )}
      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          {!full && candidates.length > 0 && (
            <>
              <select className="input w-auto max-w-full py-1.5 text-sm" value={pick} onChange={(e) => setPick(e.target.value)} aria-label={t("togetherAdd")}>
                <option value="">{t("togetherAdd")}</option>
                {candidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.group ? ` (🔗 ${c.group.label})` : ""}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn-secondary"
                disabled={pending || !pick}
                onClick={() => run(async () => {
                  const r = await groupAdd(myEntryId, Number(pick));
                  if (!r.error) setPick("");
                  return r;
                })}
              >
                {t("togetherAddButton")}
              </button>
            </>
          )}
          {full && <span className="text-sm text-slate-500">{t("togetherFull", { max })}</span>}
          {members.length > 0 && (
            <button type="button" className="text-sm text-slate-600 underline" disabled={pending} onClick={() => run(() => groupRemove(myEntryId))}>
              {t("togetherLeave")}
            </button>
          )}
        </div>
      )}
      <p className="text-xs text-slate-500">{t("togetherHint", { max })}</p>
      <FormError code={error} />
    </div>
  );
}

/** Admin: join any two players' groups, take anyone out of a group. */
export function AdminTogether({
  players,
  groups,
}: {
  players: Person[];
  groups: { id: number; label: string; color: number; members: Person[] }[];
}) {
  const t = useTranslations("week");
  const { pending, error, run } = useRun();
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const option = (p: Person) => (
    <option key={p.id} value={p.id}>
      {p.name}
      {p.group ? ` (🔗 ${p.group.label})` : ""}
    </option>
  );
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{t("adminTogetherTitle")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <select className="input w-auto max-w-full py-1.5 text-sm" value={a} onChange={(e) => setA(e.target.value)} aria-label={t("adminTogetherPlayer")}>
          <option value="">{t("adminTogetherPlayer")}</option>
          {players.map(option)}
        </select>
        <span className="text-sm text-slate-500">{t("adminTogetherWith")}</span>
        <select className="input w-auto max-w-full py-1.5 text-sm" value={b} onChange={(e) => setB(e.target.value)} aria-label={t("adminTogetherOther")}>
          <option value="">{t("adminTogetherOther")}</option>
          {players.filter((p) => String(p.id) !== a).map(option)}
        </select>
        <button
          type="button"
          className="btn-secondary"
          disabled={pending || !a || !b}
          onClick={() => run(async () => {
            const r = await groupAdd(Number(a), Number(b));
            if (!r.error) setB("");
            return r;
          })}
        >
          {t("adminTogetherJoin")}
        </button>
      </div>
      {groups.length > 0 && (
        <ul className="space-y-1 text-sm">
          {groups.map((g) => (
            <li key={g.id} className="flex flex-wrap items-center gap-1.5">
              <GroupChip label={g.label} color={g.color} />
              {g.members.map((m) => (
                <span key={m.id} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5">
                  {m.name}
                  <button type="button" disabled={pending} onClick={() => run(() => groupRemove(m.id))} className="text-slate-400 hover:text-red-700" aria-label={t("removeFromGroup", { name: m.name })}>
                    ✕
                  </button>
                </span>
              ))}
            </li>
          ))}
        </ul>
      )}
      <FormError code={error} />
    </div>
  );
}
