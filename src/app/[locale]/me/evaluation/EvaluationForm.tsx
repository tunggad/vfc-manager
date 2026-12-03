"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { attrSetFor, attrsOf, POSITION_LABEL, type AttrSet, type Position } from "@/domain/positions";
import { totalScore, type AttrValues } from "@/domain/scoring";
import { saveSelfEvaluation } from "@/server/actions/profile";
import { FormError } from "@/components/FormError";

type Props = { positions: Position[]; sets: AttrSet[]; initial: Partial<Record<AttrSet, AttrValues>> };

export function EvaluationForm({ positions, sets, initial }: Props) {
  const t = useTranslations();
  const [state, action, pending] = useActionState(saveSelfEvaluation, {});
  const [values, setValues] = useState(initial);

  const set = (s: AttrSet, a: string, v: number) =>
    setValues((prev) => ({ ...prev, [s]: { ...prev[s], [a]: v } }));

  return (
    <form action={action} className="mx-auto max-w-2xl space-y-4">
      <div className="card space-y-2">
        <h1 className="text-2xl font-bold">{t("eval.title")}</h1>
        <p className="text-sm text-slate-600">{t("eval.intro")}</p>
        <div className="flex flex-wrap gap-2 pt-1">
          {positions.map((p) => {
            const score = totalScore(values[attrSetFor(p)] ?? {}, p);
            return (
              <span key={p} className="rounded-full bg-pitch-100 px-3 py-1 text-sm font-semibold text-pitch-700">
                {POSITION_LABEL[p]}: {score?.toFixed(1) ?? "–"}
              </span>
            );
          })}
        </div>
      </div>
      <FormError code={state.error} />

      {sets.map((s) => (
        <fieldset key={s} className="card space-y-4">
          <legend className="sr-only">{t(`eval.set_${s}`)}</legend>
          <h2 className="text-lg font-semibold">{t(`eval.set_${s}`)}</h2>
          {attrsOf(s).map((a) => (
            <div key={a} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium">{t(`attrs.${a}`)}</span>
                <span className="text-right text-xs text-slate-500">{t(`attrHints.${a}`)}</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={t(`attrs.${a}`)}>
                {[1, 2, 3, 4, 5].map((v) => (
                  <label key={v} className="cursor-pointer">
                    <input
                      type="radio"
                      name={`${s}.${a}`}
                      value={v}
                      required
                      className="peer sr-only"
                      checked={values[s]?.[a] === v}
                      onChange={() => set(s, a, v)}
                    />
                    <span className="block rounded-lg border border-slate-300 py-2 text-center font-semibold peer-checked:border-pitch-600 peer-checked:bg-pitch-600 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-pitch-100">
                      {v}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ))}
          <p className="flex justify-between text-xs text-slate-500">
            <span>1 = {t("eval.worst")}</span>
            <span>5 = {t("eval.best")}</span>
          </p>
        </fieldset>
      ))}

      <button className="btn w-full" disabled={pending}>{t("common.save")}</button>
    </form>
  );
}
