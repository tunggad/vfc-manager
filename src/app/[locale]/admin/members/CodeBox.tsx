"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";

/** Shows a freshly created access code once, with a copy button. */
export function CodeBox({ code, name, expiresAt }: { code: string; name: string; expiresAt: string }) {
  const t = useTranslations();
  const format = useFormatter();
  const [copied, setCopied] = useState(false);

  return (
    <div className="rounded-lg border border-pitch-600 bg-pitch-50 p-3 text-sm">
      <p className="font-medium">{t("admin.codeFor", { name })}</p>
      <div className="my-2 flex items-center gap-2">
        <code className="rounded bg-white px-3 py-1 font-mono text-lg tracking-widest">{code}</code>
        <button
          type="button"
          className="btn-secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(code);
            setCopied(true);
          }}
        >
          {copied ? t("common.copied") : t("common.copy")}
        </button>
      </div>
      <p className="text-slate-600">
        {t("admin.codeHint", { date: format.dateTime(new Date(expiresAt), { dateStyle: "medium" }) })}
      </p>
    </div>
  );
}
