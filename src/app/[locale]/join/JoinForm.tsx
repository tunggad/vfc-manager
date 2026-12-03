"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { redeemInvite } from "@/server/actions/auth";
import { FormError } from "@/components/FormError";
import { useSubmitWithoutReset } from "@/components/useSubmitWithoutReset";

export function JoinForm({ initialCode }: { initialCode: string }) {
  const t = useTranslations("join");
  const [state, action, pending] = useActionState(redeemInvite, {});
  const onSubmit = useSubmitWithoutReset(action);

  return (
    <form onSubmit={onSubmit} className="card mx-auto max-w-sm space-y-4">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <p className="text-sm text-slate-600">{t("intro")}</p>
      <FormError code={state.error} />
      <label className="block space-y-1">
        <span className="text-sm font-medium">{t("code")}</span>
        <input
          name="code"
          defaultValue={initialCode}
          placeholder="XXXX-XXXX"
          autoCapitalize="characters"
          required
          className="input font-mono tracking-widest uppercase"
        />
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-medium">{t("username")}</span>
        <input name="username" autoComplete="username" autoCapitalize="none" className="input" />
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-medium">{t("password")}</span>
        <input name="password" type="password" autoComplete="new-password" minLength={8} required className="input" />
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-medium">{t("passwordConfirm")}</span>
        <input name="passwordConfirm" type="password" autoComplete="new-password" minLength={8} required className="input" />
      </label>
      <button className="btn w-full" disabled={pending}>{t("submit")}</button>
      <Link href="/login" className="block text-center text-sm text-pitch-700 hover:underline">
        {t("backToLogin")}
      </Link>
    </form>
  );
}
