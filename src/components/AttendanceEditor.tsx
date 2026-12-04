"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { saveAttendance } from "@/server/actions/attendance";
import type { AttendanceView } from "@/server/attendance";
import { FormError } from "./FormError";

/** LEAD/admin form: who of the team really played, plus members who played without being in it. */
export function AttendanceEditor({ view }: { view: AttendanceView }) {
  const t = useTranslations("attendance");
  const [absent, setAbsent] = useState(() => new Set(view.roster.filter((r) => r.absent).map((r) => r.registrationId)));
  const [extras, setExtras] = useState(view.extras);
  const [pick, setPick] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const candidates = view.candidates.filter((c) => !extras.some((e) => e.memberId === c.id));
  const playing = view.roster.length - absent.size + extras.length;

  const toggle = (id: number) => {
    setSaved(false);
    setAbsent((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {view.roster.map((r) => (
          <li key={r.registrationId}>
            <label className="flex cursor-pointer items-center gap-3 px-3 py-2">
              <input type="checkbox" className="h-5 w-5 accent-pitch-700" checked={!absent.has(r.registrationId)} onChange={() => toggle(r.registrationId)} />
              <span className={`flex-1 ${absent.has(r.registrationId) ? "text-slate-400 line-through" : ""}`}>{r.name}</span>
              {r.isGuest && <span className="rounded bg-sky-100 px-1.5 text-xs text-sky-800">{t("guest")}</span>}
              {absent.has(r.registrationId) && <span className="rounded bg-red-100 px-1.5 text-xs text-red-800">{t("noShow")}</span>}
            </label>
          </li>
        ))}
        {extras.map((e) => (
          <li key={e.memberId} className="flex items-center gap-3 bg-pitch-50/60 px-3 py-2">
            <span className="w-5 text-center font-bold text-pitch-700" aria-hidden>+</span>
            <span className="flex-1">{e.name}</span>
            <span className="rounded bg-pitch-100 px-1.5 text-xs text-pitch-800">{t("extra")}</span>
            <button
              type="button"
              className="rounded px-1.5 text-slate-500 hover:bg-slate-200"
              aria-label={t("removeExtra", { name: e.name })}
              onClick={() => {
                setSaved(false);
                setExtras((x) => x.filter((y) => y.memberId !== e.memberId));
              }}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-48 flex-1 space-y-1 text-sm">
          <span className="font-medium">{t("addLabel")}</span>
          <select className="input" value={pick} onChange={(e) => setPick(e.target.value)}>
            <option value="">{t("choose")}</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="btn-secondary"
          disabled={!pick}
          onClick={() => {
            const c = candidates.find((x) => x.id === Number(pick));
            if (c) setExtras((x) => [...x, { memberId: c.id, name: c.name }]);
            setPick("");
            setSaved(false);
          }}
        >
          {t("add")}
        </button>
      </div>
      <p className="text-sm text-slate-600">{t("count", { n: playing })}</p>
      <div className="flex items-center gap-3">
        <button
          type="button"
          className="btn"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await saveAttendance(view.teamId, { absent: [...absent], extras: extras.map((e) => e.memberId) });
              setError(res.error);
              setSaved(!!res.ok);
            })
          }
        >
          {t("save")}
        </button>
        {saved && <span className="text-sm text-pitch-700">✓ {t("saved")}</span>}
      </div>
      <FormError code={error} />
    </div>
  );
}
