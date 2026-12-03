"use client";

import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { POSITION_LABEL, POSITIONS } from "@/domain/positions";
import { addGuest } from "@/server/actions/tournaments";
import { FormError } from "@/components/FormError";
import { useSubmitWithoutReset } from "@/components/useSubmitWithoutReset";

export function GuestForm({ tournamentId }: { tournamentId: number }) {
  const t = useTranslations("week");
  const [state, action, pending] = useActionState(addGuest.bind(null, tournamentId), {});
  const onSubmit = useSubmitWithoutReset(action);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);

  return (
    <form ref={form} onSubmit={onSubmit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <label className="block space-y-1">
          <span className="text-sm font-medium">{t("guestName")}</span>
          <input name="guestName" required minLength={2} maxLength={40} className="input" />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium">{t("guestPosition")}</span>
          <select name="guestPosition" required defaultValue="" className="input">
            <option value="" disabled>—</option>
            {POSITIONS.map((p) => <option key={p} value={p}>{POSITION_LABEL[p]}</option>)}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium">{t("guestLevel")}</span>
          <select name="guestLevel" defaultValue="5" className="input">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>
      <FormError code={state.error} />
      <button className="btn-secondary" disabled={pending}>{t("addGuest")}</button>
    </form>
  );
}
