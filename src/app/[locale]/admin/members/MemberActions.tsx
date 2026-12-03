"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { ROLES, type MemberStatus, type Role } from "@/db/schema";
import { createAccessCode, setRole, setStatus, type CodeState } from "@/server/actions/members";
import { FormError } from "@/components/FormError";
import { CodeBox } from "./CodeBox";

type Props = { member: { id: number; role: Role; status: MemberStatus }; isSelf: boolean };

export function MemberActions({ member, isSelf }: Props) {
  const t = useTranslations();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<CodeState>({});

  const run = (fn: () => Promise<CodeState>) =>
    startTransition(async () => setResult(await fn()));

  return (
    <div className="flex flex-col gap-2 sm:items-end">
      <div className="flex flex-wrap gap-2">
        <select
          aria-label={t("admin.role")}
          className="btn-secondary"
          value={member.role}
          disabled={pending || isSelf}
          onChange={(e) => run(() => setRole(member.id, e.target.value))}
        >
          {ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
        </select>
        {member.status !== "INACTIVE" && (
          <button className="btn-secondary" disabled={pending} onClick={() => run(() => createAccessCode(member.id))}>
            {t("admin.newCode")}
          </button>
        )}
        {!isSelf && (
          <button
            className="btn-secondary"
            disabled={pending}
            onClick={() => run(() => setStatus(member.id, member.status === "INACTIVE" ? "ACTIVE" : "INACTIVE"))}
          >
            {member.status === "INACTIVE" ? t("admin.activate") : t("admin.deactivate")}
          </button>
        )}
      </div>
      <FormError code={result.error} />
      {result.code && <CodeBox code={result.code} name={result.name!} expiresAt={result.expiresAt!} />}
    </div>
  );
}
