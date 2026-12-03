"use client";

import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { addMember } from "@/server/actions/members";
import { ROLES } from "@/db/schema";
import { FormError } from "@/components/FormError";
import { CodeBox } from "./CodeBox";
import { useSubmitWithoutReset } from "@/components/useSubmitWithoutReset";

export function AddMemberForm() {
  const t = useTranslations();
  const [state, action, pending] = useActionState(addMember, {});
  const onSubmit = useSubmitWithoutReset(action);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.code) form.current?.reset();
  }, [state]);

  return (
    <section className="card space-y-3">
      <h2 className="font-semibold">{t("admin.addMember")}</h2>
      <form ref={form} onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="block flex-1 space-y-1">
          <span className="text-sm font-medium">{t("admin.displayName")}</span>
          <input name="displayName" required minLength={2} maxLength={40} className="input" />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium">{t("admin.role")}</span>
          <select name="role" defaultValue="STANDARD" className="input">
            {ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
          </select>
        </label>
        <button className="btn" disabled={pending}>{t("admin.add")}</button>
      </form>
      <FormError code={state.error} />
      {state.code && <CodeBox code={state.code} name={state.name!} expiresAt={state.expiresAt!} />}
    </section>
  );
}
