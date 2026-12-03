"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { adminAddMember } from "@/server/actions/tournaments";
import { FormError } from "@/components/FormError";

export function AdminAddMember({ tournamentId, candidates }: { tournamentId: number; candidates: { id: number; name: string }[] }) {
  const t = useTranslations("week");
  const [selected, setSelected] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <select aria-label={t("adminAdd")} className="input flex-1" value={selected} onChange={(e) => setSelected(e.target.value)}>
          <option value="">—</option>
          {candidates.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button
          type="button"
          className="btn-secondary"
          disabled={!selected || pending}
          onClick={() =>
            start(async () => {
              const r = await adminAddMember(tournamentId, Number(selected));
              setError(r.error);
              if (!r.error) setSelected("");
            })
          }
        >
          {t("adminAddButton")}
        </button>
      </div>
      <FormError code={error} />
    </div>
  );
}
