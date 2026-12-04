import { useFormatter, useTranslations } from "next-intl";
import type { TeamColor } from "@/db/schema";
import { TeamDot } from "./TeamDot";

export type MatchItem = {
  id: number;
  slot: number;
  pitch: number;
  startsAt: number;
  home: { id: number; color: TeamColor };
  away: { id: number; color: TeamColor };
  homeGoals: number | null;
  awayGoals: number | null;
};

/** Fixtures grouped by time slot, with results where entered. Highlights the matches of `myTeamId`. */
export function MatchList({ matches, myTeamId, pitches = 1 }: { matches: MatchItem[]; myTeamId?: number; pitches?: number }) {
  const t = useTranslations();
  const format = useFormatter();
  const slots = [...new Set(matches.map((m) => m.slot))];
  const name = (c: TeamColor) => t(`colors.${c}`);
  return (
    <ol className="divide-y divide-slate-100">
      {slots.map((slot) => {
        const list = matches.filter((m) => m.slot === slot);
        return (
          <li key={slot} className="flex gap-3 py-1.5">
            <span className="w-12 shrink-0 pt-1 text-sm tabular-nums text-slate-500">
              {format.dateTime(new Date(list[0].startsAt), { hour: "2-digit", minute: "2-digit" })}
            </span>
            <ul className="min-w-0 flex-1 space-y-1">
              {list.map((m) => {
                const mine = myTeamId !== undefined && (m.home.id === myTeamId || m.away.id === myTeamId);
                const done = m.homeGoals !== null && m.awayGoals !== null;
                const homeWon = done && m.homeGoals! > m.awayGoals!;
                const awayWon = done && m.awayGoals! > m.homeGoals!;
                return (
                  <li
                    key={m.id}
                    className={`grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-md px-2 py-1 text-sm ${mine ? "bg-pitch-50 ring-1 ring-pitch-200" : ""}`}
                  >
                    <span className={`flex min-w-0 items-center justify-end gap-1.5 text-right ${homeWon ? "font-semibold" : ""}`}>
                      <span className="truncate">{name(m.home.color)}</span>
                      <TeamDot color={m.home.color} />
                    </span>
                    <span
                      className={`min-w-14 rounded px-2 py-0.5 text-center font-semibold tabular-nums ${done ? "bg-slate-800 text-white" : "bg-slate-100 text-slate-400"}`}
                    >
                      {done ? `${m.homeGoals} – ${m.awayGoals}` : "– : –"}
                    </span>
                    <span className={`flex min-w-0 items-center gap-1.5 ${awayWon ? "font-semibold" : ""}`}>
                      <TeamDot color={m.away.color} />
                      <span className="truncate">{name(m.away.color)}</span>
                      {pitches > 1 && <span className="ml-auto shrink-0 text-xs text-slate-400">{t("results.pitchN", { n: m.pitch + 1 })}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}
