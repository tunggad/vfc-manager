import { useTranslations } from "next-intl";
import type { TeamColor } from "@/db/schema";
import type { StandingRow } from "@/domain/standings";
import { TeamDot } from "./TeamDot";

const MEDAL: Record<number, string> = { 1: "🥇", 2: "🥈" };

/**
 * League table of one tournament. With `finalRanks` (closed tournament) the places are the
 * final ones, including an admin's decision on a tie.
 */
export function StandingsTable({
  rows,
  colors,
  myTeamId,
  finalRanks,
}: {
  rows: StandingRow[];
  colors: Map<number, TeamColor>;
  myTeamId?: number;
  finalRanks?: Map<number, number | null>;
}) {
  const t = useTranslations("results");
  const tc = useTranslations("colors");
  const place = (r: StandingRow) => finalRanks?.get(r.team) ?? r.rank;
  const sorted = finalRanks ? [...rows].sort((a, b) => place(a) - place(b)) : rows;
  const th = "px-1.5 py-1 text-right font-medium";
  const td = "px-1.5 py-1.5 text-right tabular-nums";
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[20rem] text-sm">
        <thead className="text-xs text-slate-500">
          <tr className="border-b border-slate-200">
            <th className="w-8 px-1.5 py-1 text-left font-medium">#</th>
            <th className="px-1.5 py-1 text-left font-medium">{t("team")}</th>
            <th className={th} title={t("playedLong")}>{t("played")}</th>
            <th className={th} title={t("wonLong")}>{t("won")}</th>
            <th className={th} title={t("drawnLong")}>{t("drawn")}</th>
            <th className={th} title={t("lostLong")}>{t("lost")}</th>
            <th className={`${th} hidden sm:table-cell`} title={t("goalsLong")}>{t("goals")}</th>
            <th className={th} title={t("diffLong")}>{t("diff")}</th>
            <th className={`${th} text-slate-800`} title={t("pointsLong")}>{t("points")}</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r, i) => {
            const p = place(r);
            const shared = !finalRanks && sorted.some((x, j) => j !== i && x.rank === r.rank);
            return (
              <tr
                key={r.team}
                className={`border-b border-slate-100 ${r.team === myTeamId ? "bg-pitch-50" : ""} ${finalRanks && p <= 2 ? "font-semibold" : ""}`}
              >
                <td className="px-1.5 py-1.5 tabular-nums text-slate-500" title={shared ? t("sharedRank") : undefined}>
                  {finalRanks && MEDAL[p] ? MEDAL[p] : `${p}${shared ? "=" : ""}`}
                </td>
                <td className="px-1.5 py-1.5">
                  <span className="flex items-center gap-1.5">
                    <TeamDot color={colors.get(r.team)!} />
                    {tc(colors.get(r.team)!)}
                  </span>
                </td>
                <td className={td}>{r.played}</td>
                <td className={td}>{r.won}</td>
                <td className={td}>{r.drawn}</td>
                <td className={td}>{r.lost}</td>
                <td className={`${td} hidden sm:table-cell`}>
                  {r.goalsFor}:{r.goalsAgainst}
                </td>
                <td className={td}>{r.goalDiff > 0 ? `+${r.goalDiff}` : r.goalDiff}</td>
                <td className={`${td} font-bold text-slate-900`}>{r.points}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
