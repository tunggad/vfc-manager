"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { POSITION_LABEL, POSITIONS, type Position } from "@/domain/positions";
import { saveProfile } from "@/server/actions/profile";
import { FormError } from "@/components/FormError";
import { useSubmitWithoutReset } from "@/components/useSubmitWithoutReset";

type Initial = {
  displayName: string;
  shirtNumber: number | null;
  heightCm: number | null;
  weightKg: number | null;
  position1: Position | null;
  position2: Position | null;
};

export function ProfileForm({ initial }: { initial: Initial }) {
  const t = useTranslations("profile");
  const tp = useTranslations("positions");
  const [state, action, pending] = useActionState(saveProfile, {});
  const onSubmit = useSubmitWithoutReset(action);
  const [pos1, setPos1] = useState<string>(initial.position1 ?? "");

  return (
    <form onSubmit={onSubmit} className="card mx-auto max-w-lg space-y-4">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <FormError code={state.error} />

      <label className="block space-y-1">
        <span className="text-sm font-medium">{t("displayName")}</span>
        <input name="displayName" defaultValue={initial.displayName} required minLength={2} maxLength={40} className="input" />
      </label>

      <div className="grid grid-cols-3 gap-3">
        <label className="block space-y-1">
          <span className="text-sm font-medium">{t("shirtNumber")}</span>
          <input name="shirtNumber" type="number" inputMode="numeric" min={1} max={99} defaultValue={initial.shirtNumber ?? ""} className="input" />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium">{t("heightCm")}</span>
          <input name="heightCm" type="number" inputMode="numeric" min={120} max={230} defaultValue={initial.heightCm ?? ""} className="input" />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium">{t("weightKg")}</span>
          <input name="weightKg" type="number" inputMode="numeric" min={35} max={180} defaultValue={initial.weightKg ?? ""} className="input" />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="block space-y-1">
          <span className="text-sm font-medium">{t("position1")}</span>
          <select name="position1" required value={pos1} onChange={(e) => setPos1(e.target.value)} className="input">
            <option value="" disabled>—</option>
            {POSITIONS.map((p) => <option key={p} value={p}>{POSITION_LABEL[p]}</option>)}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium">{t("position2")}</span>
          <select name="position2" defaultValue={initial.position2 ?? ""} className="input">
            <option value="">{t("none")}</option>
            {POSITIONS.filter((p) => p !== pos1).map((p) => <option key={p} value={p}>{POSITION_LABEL[p]}</option>)}
          </select>
        </label>
      </div>
      <section aria-labelledby="position-legend" className="rounded-lg border border-slate-200 bg-slate-50 p-3">
        <h2 id="position-legend" className="mb-2 text-sm font-semibold">{tp("legendTitle")}</h2>
        <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
          {POSITIONS.map((p) => (
            <div key={p} className="flex gap-2">
              <dt className="w-14 shrink-0 font-mono font-semibold text-pitch-700">{POSITION_LABEL[p]}</dt>
              <dd>
                <span className="font-medium">{tp(`${p}.name`)}</span>
                <span className="text-slate-500"> – {tp(`${p}.role`)}</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <p className="text-sm text-slate-500">{t("positionsHint")}</p>

      <button className="btn w-full" disabled={pending}>{t("save")}</button>
    </form>
  );
}
