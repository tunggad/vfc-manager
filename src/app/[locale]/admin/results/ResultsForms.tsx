"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { TeamColor } from "@/db/schema";
import { closeTournament, saveResult, updateSchedule } from "@/server/actions/results";
import { FormError } from "@/components/FormError";
import { TeamDot } from "@/components/TeamDot";
import type { MatchItem } from "@/components/MatchList";
import type { ScheduleSettings } from "@/domain/schedule";

const parseGoals = (s: string) => (s.trim() === "" ? null : /^\d{1,2}$/.test(s.trim()) ? Number(s.trim()) : NaN);

/** One match row with two goal inputs. Saves when both are filled (or both cleared). */
function ResultRow({ m, pitches }: { m: MatchItem; pitches: number }) {
  const t = useTranslations();
  const [home, setHome] = useState(m.homeGoals?.toString() ?? "");
  const [away, setAway] = useState(m.awayGoals?.toString() ?? "");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const h = parseGoals(home);
  const a = parseGoals(away);
  const valid = !Number.isNaN(h) && !Number.isNaN(a) && (h === null) === (a === null);
  const changed = h !== m.homeGoals || a !== m.awayGoals;
  const save = () => {
    if (!valid || !changed) return;
    start(async () => setError((await saveResult(m.id, h, a)).error));
  };
  const input = "input w-14 px-1 text-center text-lg font-semibold tabular-nums";
  const label = (c: TeamColor) => t(`colors.${c}`);
  return (
    <li className="py-1">
      <div className="grid grid-cols-[1fr_auto_auto_auto_1fr_auto] items-center gap-2">
        <span className="flex min-w-0 items-center justify-end gap-1.5 text-right text-sm">
          <span className="truncate">{label(m.home.color)}</span>
          <TeamDot color={m.home.color} />
        </span>
        <input
          className={input}
          inputMode="numeric"
          aria-label={t("results.goalsOf", { team: label(m.home.color) })}
          value={home}
          onChange={(e) => setHome(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
        />
        <span className="text-slate-400">:</span>
        <input
          className={input}
          inputMode="numeric"
          aria-label={t("results.goalsOf", { team: label(m.away.color) })}
          value={away}
          onChange={(e) => setAway(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
        />
        <span className="flex min-w-0 items-center gap-1.5 text-sm">
          <TeamDot color={m.away.color} />
          <span className="truncate">{label(m.away.color)}</span>
          {pitches > 1 && <span className="shrink-0 text-xs text-slate-400">{t("results.pitchN", { n: m.pitch + 1 })}</span>}
        </span>
        <span className="w-16 text-right">
          {changed ? (
            <button type="button" className="btn px-2 py-1 text-xs" disabled={!valid || pending} onClick={save}>
              {t("results.save")}
            </button>
          ) : m.homeGoals !== null ? (
            <span className="text-xs text-pitch-700">✓ {t("results.saved")}</span>
          ) : null}
        </span>
      </div>
      {!valid && <p className="mt-1 text-right text-xs text-red-700">{t("errors.resultInvalid")}</p>}
      <FormError code={error} />
    </li>
  );
}

export function ResultsEditor({ matches, pitches }: { matches: MatchItem[]; pitches: number }) {
  const format = useFormatter();
  const slots = [...new Set(matches.map((m) => m.slot))];
  return (
    <ol className="divide-y divide-slate-100">
      {slots.map((slot) => {
        const list = matches.filter((m) => m.slot === slot);
        return (
          <li key={slot} className="flex gap-2 py-1">
            <span className="w-11 shrink-0 pt-2.5 text-sm tabular-nums text-slate-500">
              {format.dateTime(new Date(list[0].startsAt), { hour: "2-digit", minute: "2-digit" })}
            </span>
            <ul className="min-w-0 flex-1">
              {list.map((m) => (
                // key includes the stored result so the inputs reset after a save
                <ResultRow key={`${m.id}:${m.homeGoals}:${m.awayGoals}`} m={m} pitches={pitches} />
              ))}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}

export function ScheduleForm({ tournamentId, settings, autoMinutes }: { tournamentId: number; settings: ScheduleSettings; autoMinutes: number }) {
  const t = useTranslations("results");
  const [minutes, setMinutes] = useState(settings.matchMinutes?.toString() ?? "");
  const [brk, setBrk] = useState(settings.breakMinutes.toString());
  const [pitches, setPitches] = useState<1 | 2>(settings.pitches);
  const [double, setDouble] = useState(settings.double);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await updateSchedule(tournamentId, {
            matchMinutes: minutes.trim() ? Number(minutes) : null,
            breakMinutes: Number(brk),
            pitches,
            double,
          });
          setError(res.error);
        });
      }}
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="block space-y-1 text-sm">
          <span className="font-medium">{t("matchMinutes")}</span>
          <input
            className="input"
            inputMode="numeric"
            placeholder={t("auto", { n: autoMinutes })}
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium">{t("breakMinutes")}</span>
          <input className="input" inputMode="numeric" value={brk} onChange={(e) => setBrk(e.target.value)} />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium">{t("pitches")}</span>
          <select className="input" value={pitches} onChange={(e) => setPitches(Number(e.target.value) === 2 ? 2 : 1)}>
            <option value={1}>1</option>
            <option value={2}>2</option>
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium">{t("format")}</span>
          <select className="input" value={double ? "2" : "1"} onChange={(e) => setDouble(e.target.value === "2")}>
            <option value="1">{t("single")}</option>
            <option value="2">{t("double")}</option>
          </select>
        </label>
      </div>
      <p className="text-xs text-slate-500">{t("scheduleHint")}</p>
      <button className="btn-secondary" disabled={pending}>{t("rebuild")}</button>
      <FormError code={error} />
    </form>
  );
}

export function CloseForm({
  tournamentId,
  firstOptions,
  secondOptions,
  colors,
  pointsHint,
}: {
  /** What closing gives (depends on the number of teams). */
  pointsHint: string;
  tournamentId: number;
  firstOptions: number[];
  /** Second-place options for each possible winner. */
  secondOptions: Record<number, number[]>;
  colors: Record<number, TeamColor>;
}) {
  const t = useTranslations();
  const [first, setFirst] = useState(firstOptions[0]);
  const seconds = secondOptions[first] ?? [];
  const [second, setSecond] = useState(seconds[0]);
  const secondValid = seconds.includes(second) ? second : seconds[0];
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const needsNote = firstOptions.length > 1 || seconds.length > 1;
  const name = (id: number) => t("teams.teamName", { color: t(`colors.${colors[id]}`) });
  const pick = (label: string, options: number[], value: number, set: (v: number) => void) => (
    <label className="block space-y-1 text-sm">
      <span className="font-medium">{label}</span>
      {options.length > 1 ? (
        <select className="input" value={value} onChange={(e) => set(Number(e.target.value))}>
          {options.map((id) => (
            <option key={id} value={id}>{name(id)}</option>
          ))}
        </select>
      ) : (
        <span className="flex items-center gap-2 py-2 font-semibold">
          <TeamDot color={colors[value]} /> {name(value)}
        </span>
      )}
    </label>
  );
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!window.confirm(t("results.closeConfirm", { first: name(first), second: name(secondValid) }))) return;
        start(async () => setError((await closeTournament(tournamentId, { first, second: secondValid, note: needsNote ? note : undefined })).error));
      }}
    >
      {needsNote && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{t("results.tieHint")}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {pick(`🥇 ${t("results.first")}`, firstOptions, first, (v) => {
          setFirst(v);
          setSecond((secondOptions[v] ?? [])[0]);
        })}
        {pick(`🥈 ${t("results.second")}`, seconds, secondValid, setSecond)}
      </div>
      {needsNote && (
        <label className="block space-y-1 text-sm">
          <span className="font-medium">{t("results.rankNote")}</span>
          <textarea
            className="input min-h-16"
            required
            minLength={3}
            maxLength={300}
            placeholder={t("results.rankNotePlaceholder")}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
      )}
      <p className="text-sm text-slate-600">{pointsHint}</p>
      <button className="btn" disabled={pending || (needsNote && note.trim().length < 3)}>{t("results.close")}</button>
      <FormError code={error} />
    </form>
  );
}
