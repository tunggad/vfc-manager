"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { login } from "@/server/actions/auth";
import { FormError } from "@/components/FormError";
import { useSubmitWithoutReset } from "@/components/useSubmitWithoutReset";

export function LoginForm() {
  const t = useTranslations("login");
  const [state, action, pending] = useActionState(login, {});
  const onSubmit = useSubmitWithoutReset(action);

  return (
    <form onSubmit={onSubmit} className="card mx-auto max-w-sm space-y-4">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <FormError code={state.error} />
      <label className="block space-y-1">
        <span className="text-sm font-medium">{t("username")}</span>
        <input name="username" autoComplete="username" autoCapitalize="none" required className="input" />
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-medium">{t("password")}</span>
        <input name="password" type="password" autoComplete="current-password" required className="input" />
      </label>
      <button className="btn w-full" disabled={pending}>{t("submit")}</button>
      <Link href="/join" className="block text-center text-sm text-pitch-700 hover:underline">
        {t("haveCode")}
      </Link>
    </form>
  );
}
