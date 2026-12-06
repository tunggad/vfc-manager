"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

/**
 * Shows a freshly created access code once, with a link that opens the sign-up / password reset
 * form with the code filled in. The link has no language part, so it opens in the member's
 * browser language. It uses the address the admin is on (e.g. https://vfc.fast-crm.dnsuser.de).
 */
export function CodeBox({ code, name, expiresAt }: { code: string; name: string; expiresAt: string }) {
  const t = useTranslations();
  const format = useFormatter();
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const [link, setLink] = useState("");
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    setLink(`${window.location.origin}/join?code=${encodeURIComponent(code)}`);
    setCanShare(typeof navigator.share === "function");
  }, [code]);

  const copy = async (what: "code" | "link") => {
    await navigator.clipboard?.writeText(what === "code" ? code : link);
    setCopied(what);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <div className="space-y-2 rounded-lg border border-pitch-600 bg-pitch-50 p-3 text-sm">
      <p className="font-medium">{t("admin.codeFor", { name })}</p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="rounded bg-white px-3 py-1 font-mono text-lg tracking-widest">{code}</code>
        <button type="button" className="btn-secondary" onClick={() => void copy("code")}>
          {copied === "code" ? `✓ ${t("common.copied")}` : t("common.copy")}
        </button>
      </div>
      {link && (
        <div className="space-y-1">
          <p className="text-slate-600">{t("admin.codeLinkHint")}</p>
          <a href={link} target="_blank" rel="noreferrer" className="block break-all rounded bg-white px-3 py-2 font-mono text-xs text-pitch-700 hover:underline">
            {link}
          </a>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={() => void copy("link")}>
              {copied === "link" ? `✓ ${t("common.copied")}` : `🔗 ${t("admin.copyLink")}`}
            </button>
            {canShare && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => void navigator.share({ title: t("admin.codeFor", { name }), text: t("admin.codeShareText", { name }), url: link }).catch(() => {})}
              >
                ↗ {t("admin.shareLink")}
              </button>
            )}
          </div>
        </div>
      )}
      <p className="text-slate-600">
        {t("admin.codeHint", { date: format.dateTime(new Date(expiresAt), { dateStyle: "medium" }) })}
      </p>
    </div>
  );
}
