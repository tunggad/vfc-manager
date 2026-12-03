"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { saveSocialRating } from "@/server/actions/ratings";
import { FormError } from "@/components/FormError";

const FACES = ["😣", "🙁", "😐", "🙂", "😍"];

/** Saves on click. Only the member who gave the rating ever sees it. */
export function SocialRating({ rateeId, name, initial }: { rateeId: number; name: string; initial?: number }) {
  const t = useTranslations("rate");
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  return (
    <section className="card space-y-3">
      <h2 className="text-lg font-semibold">{t("socialTitle", { name })}</h2>
      <p className="text-sm text-slate-600">{t("socialIntro")}</p>
      <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={t("socialTitle", { name })}>
        {FACES.map((face, i) => {
          const v = i + 1;
          return (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={value === v}
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const res = await saveSocialRating(rateeId, v);
                  if (res.error) setError(res.error);
                  else {
                    setError(undefined);
                    setValue(v);
                  }
                })
              }
              className={`flex flex-col items-center rounded-lg border py-2 ${
                value === v ? "border-pitch-600 bg-pitch-600 text-white" : "border-slate-300 hover:bg-slate-50"
              }`}
            >
              <span className="text-2xl">{face}</span>
              <span className="text-xs font-semibold">{v}</span>
            </button>
          );
        })}
      </div>
      <p className="flex justify-between text-xs text-slate-500">
        <span>1 = {t("socialLow")}</span>
        <span>5 = {t("socialHigh")}</span>
      </p>
      <FormError code={error} />
      <p className="rounded-lg bg-slate-100 p-2 text-xs text-slate-600">🔒 {t("socialPrivacy")}</p>
    </section>
  );
}
