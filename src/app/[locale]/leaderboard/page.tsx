import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCurrentMember } from "@/server/auth";
import { getActiveSeason, listSeasons } from "@/server/tournaments";
import { closedTournaments, getSeason, seasonLeaderboard } from "@/server/matches";
import { TeamDot } from "@/components/TeamDot";

const PODIUM = ["bg-amber-50 ring-1 ring-amber-300", "bg-slate-50 ring-1 ring-slate-300", "bg-orange-50 ring-1 ring-orange-200"];
const MEDAL = ["🥇", "🥈", "🥉"];

/** Public season leaderboard (no login needed). ?season=<id> shows a past season. */
export default async function LeaderboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ season?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { season: seasonParam } = await searchParams;
  const t = await getTranslations();
  const format = await getFormatter();
  const me = await getCurrentMember();
  const seasons = listSeasons();
  const season = (seasonParam ? getSeason(Number(seasonParam)) : null) ?? getActiveSeason() ?? seasons[0] ?? null;
  const rows = season ? seasonLeaderboard(season.id) : [];
  const tournaments = season ? closedTournaments(season.id) : [];

  return (
    <div className="space-y-4">
      <section className="card space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-2xl font-bold">{t("leaderboard.title")}</h1>
          {seasons.length > 1 && (
            <nav className="flex flex-wrap gap-1 text-sm" aria-label={t("leaderboard.seasons")}>
              {seasons.map((s) => (
                <Link
                  key={s.id}
                  href={`/leaderboard?season=${s.id}`}
                  className={`rounded-full px-3 py-1 ${s.id === season?.id ? "bg-pitch-700 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
                >
                  {s.name}
                </Link>
              ))}
            </nav>
          )}
        </div>
        {season && (
          <p className="text-sm text-slate-600">
            {season.name}
            {season.status === "ACTIVE" ? ` · ${t("leaderboard.running")}` : ` · ${t("leaderboard.ended")}`} ·{" "}
            {t("leaderboard.tournaments", { count: tournaments.length })}
          </p>
        )}
        <p className="text-xs text-slate-500">{t("leaderboard.rules")}</p>
      </section>

      <section className="card">
        {rows.length === 0 ? (
          <p className="text-slate-600">{season ? t("leaderboard.empty") : t("leaderboard.noSeason")}</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-500">
              <tr className="border-b border-slate-200">
                <th className="w-10 py-1 text-left font-medium">#</th>
                <th className="py-1 text-left font-medium">{t("leaderboard.player")}</th>
                <th className="px-1.5 py-1 text-right font-medium" title={t("leaderboard.winsLong")}>🥇</th>
                <th className="px-1.5 py-1 text-right font-medium" title={t("leaderboard.runnerUpsLong")}>🥈</th>
                <th className="px-1.5 py-1 text-right font-medium" title={t("leaderboard.playedLong")}>{t("leaderboard.played")}</th>
                <th className="px-1.5 py-1 text-right font-medium text-slate-800">{t("leaderboard.points")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.memberId}
                  className={`border-b border-white ${r.rank <= 3 && r.points > 0 ? PODIUM[r.rank - 1] : ""} ${me?.id === r.memberId ? "font-semibold" : ""}`}
                >
                  <td className="py-2 pl-1 tabular-nums">{r.rank <= 3 && r.points > 0 ? MEDAL[r.rank - 1] : r.rank}</td>
                  <td className="py-2">
                    {r.name}
                    {r.shirtNumber !== null && <span className="ml-1 text-xs text-slate-400">#{r.shirtNumber}</span>}
                    {me?.id === r.memberId && <span className="ml-1 text-xs font-normal text-slate-500">({t("admin.you")})</span>}
                  </td>
                  <td className="px-1.5 py-2 text-right tabular-nums">{r.wins}</td>
                  <td className="px-1.5 py-2 text-right tabular-nums">{r.runnerUps}</td>
                  <td className="px-1.5 py-2 text-right tabular-nums text-slate-500">{r.played}</td>
                  <td className="px-1.5 py-2 text-right text-base font-bold tabular-nums">{r.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {tournaments.length > 0 && (
        <section className="card space-y-2">
          <h2 className="text-lg font-semibold">{t("leaderboard.history")}</h2>
          <ul className="divide-y divide-slate-100 text-sm">
            {tournaments.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                {me ? (
                  <Link href={`/tournaments/${x.id}`} className="font-medium text-pitch-700 hover:underline">
                    {format.dateTime(x.startsAt, { weekday: "short", day: "numeric", month: "numeric" })}
                  </Link>
                ) : (
                  <span className="font-medium">{format.dateTime(x.startsAt, { weekday: "short", day: "numeric", month: "numeric" })}</span>
                )}
                <span className="flex items-center gap-3 text-slate-700">
                  {x.winner && (
                    <span className="flex items-center gap-1">
                      🥇 <TeamDot color={x.winner} /> {t(`colors.${x.winner}`)}
                    </span>
                  )}
                  {x.runnerUp && (
                    <span className="flex items-center gap-1">
                      🥈 <TeamDot color={x.runnerUp} /> {t(`colors.${x.runnerUp}`)}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
