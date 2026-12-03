"use client";

import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { saveLocale } from "@/server/actions/preferences";

const LABELS: Record<Locale, string> = { vi: "🇻🇳 VI", de: "🇩🇪 DE" };

export function LanguageSwitcher() {
  const t = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  return (
    <select
      aria-label={t("language")}
      className="rounded-md bg-white/10 px-2 py-1 text-white"
      value={locale}
      disabled={pending}
      onChange={(e) => {
        const next = e.target.value as Locale;
        startTransition(async () => {
          await saveLocale(next);
          router.replace(pathname, { locale: next });
        });
      }}
    >
      {routing.locales.map((l) => (
        <option key={l} value={l} className="text-slate-900">{LABELS[l]}</option>
      ))}
    </select>
  );
}
