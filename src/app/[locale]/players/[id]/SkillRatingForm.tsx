"use client";

import { useActionState, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { attrsOf, type AttrSet } from "@/domain/positions";
import type { AttrValues } from "@/domain/scoring";
import { deleteSkillRating, saveSkillRating } from "@/server/actions/ratings";
import { FormError } from "@/components/FormError";
import { RatingScale } from "@/components/RatingScale";
import { useSubmitWithoutReset } from "@/components/useSubmitWithoutReset";

type Props = { rateeId: number; name: string; sets: AttrSet[]; initial: Partial<Record<AttrSet, AttrValues>> };

export function SkillRatingForm({ rateeId, name, sets, initial }: Props) {
  const t = useTranslations();
  const [state, action, pending] = useActionState(saveSkillRating.bind(null, rateeId), {});
  const onSubmit = useSubmitWithoutReset(action);
  const [values, setValues] = useState(initial);
  const [removing, startRemove] = useTransition();
  const hasRating = sets.some((s) => initial[s]);

  return (
    <form onSubmit={onSubmit} className="card space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{t("rate.skillTitle", { name })}</h2>
        <p className="text-sm text-slate-600">{t("rate.skillIntro")}</p>
      </div>
      <FormError code={state.error} />
      {sets.map((s) => (
        <fieldset key={s} className="space-y-3">
          {sets.length > 1 && <legend className="mb-2 font-semibold">{t(`eval.set_${s}`)}</legend>}
          {attrsOf(s).map((a) => (
            <RatingScale
              key={a}
              name={`${s}.${a}`}
              label={t(`attrs.${a}`)}
              hint={t(`attrHints.${a}`)}
              value={values[s]?.[a]}
              onChange={(v) => setValues((prev) => ({ ...prev, [s]: { ...prev[s], [a]: v } }))}
            />
          ))}
        </fieldset>
      ))}
      <p className="flex justify-between text-xs text-slate-500">
        <span>1 = {t("eval.worst")}</span>
        <span>5 = {t("eval.best")}</span>
      </p>
      {state.saved && !pending && <p className="rounded-lg bg-pitch-50 p-2 text-sm text-pitch-700">{t("rate.saved")}</p>}
      <div className="flex gap-2">
        <button className="btn flex-1" disabled={pending}>{hasRating ? t("rate.update") : t("rate.save")}</button>
        {hasRating && (
          <button
            type="button"
            className="btn-secondary"
            disabled={removing}
            onClick={() =>
              startRemove(async () => {
                await deleteSkillRating(rateeId);
                setValues({});
              })
            }
          >
            {t("rate.remove")}
          </button>
        )}
      </div>
    </form>
  );
}
