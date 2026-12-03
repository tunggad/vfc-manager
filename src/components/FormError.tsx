"use client";

import { useTranslations } from "next-intl";

export function FormError({ code }: { code?: string }) {
  const t = useTranslations("errors");
  if (!code) return null;
  return (
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
      {t.has(code) ? t(code) : t("unknown")}
    </p>
  );
}
