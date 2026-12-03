"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { createTournament, startSeason, updateTournament, type FormState } from "@/server/actions/tournaments";
import { FormError } from "@/components/FormError";
import { useSubmitWithoutReset } from "@/components/useSubmitWithoutReset";

export function StartSeasonForm({ defaultName, today }: { defaultName: string; today: string }) {
  const t = useTranslations("season");
  const [state, action, pending] = useActionState(startSeason, {});
  const onSubmit = useSubmitWithoutReset(action);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <label className="block flex-1 space-y-1">
        <span className="text-sm font-medium">{t("name")}</span>
        <input name="name" required minLength={2} maxLength={40} defaultValue={defaultName} className="input" />
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-medium">{t("startDate")}</span>
        <input name="startDate" type="date" required defaultValue={today} className="input" />
      </label>
      <button className="btn" disabled={pending}>{t("start")}</button>
      <FormError code={state.error} />
    </form>
  );
}

export type TournamentDefaults = {
  date: string;
  startTime: string;
  endTime: string;
  deadlineDate: string;
  deadlineTime: string;
  location: string;
  maxPlayers: number;
};

/** Create form when tournamentId is undefined, otherwise edit form. */
export function TournamentForm({ tournamentId, defaults, tz }: { tournamentId?: number; defaults: TournamentDefaults; tz: string }) {
  const t = useTranslations("season");
  const [state, action, pending] = useActionState<FormState, FormData>(
    tournamentId ? updateTournament.bind(null, tournamentId) : createTournament,
    {},
  );
  const onSubmit = useSubmitWithoutReset(action);
  const field = (name: keyof TournamentDefaults, type: string, extra: Record<string, unknown> = {}, cls = "") => (
    <label className={`block space-y-1 ${cls}`}>
      <span className="text-sm font-medium">{t(name)}</span>
      <input name={name} type={type} defaultValue={defaults[name]} className="input" {...extra} />
    </label>
  );
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {field("date", "date", { required: true }, "col-span-2 sm:col-span-1")}
        {field("startTime", "time", { required: true })}
        {field("endTime", "time", { required: true })}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {field("deadlineDate", "date", { required: true })}
        {field("deadlineTime", "time", { required: true })}
      </div>
      <div className="grid grid-cols-[1fr_8rem] gap-3">
        {field("location", "text", { maxLength: 80 })}
        {field("maxPlayers", "number", { min: 8, max: 80, required: true, inputMode: "numeric" })}
      </div>
      <p className="text-xs text-slate-500">{t("maxHint")} {t("timeZoneHint", { tz })}</p>
      <FormError code={state.error} />
      {state.ok && tournamentId && <p className="text-sm text-pitch-700">{t("saved")}</p>}
      <button className="btn" disabled={pending}>{tournamentId ? t("save") : t("create")}</button>
    </form>
  );
}
