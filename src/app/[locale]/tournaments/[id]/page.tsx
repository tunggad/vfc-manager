import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link, redirect } from "@/i18n/navigation";
import { getCurrentMember } from "@/server/auth";
import { getTournament } from "@/server/tournaments";
import { getMatches, getSeason, getStandings, scheduleInfo } from "@/server/matches";
import { getTeams } from "@/server/teams";
import { pointsRule } from "@/domain/ledger";
import { MatchList } from "@/components/MatchList";
import { StandingsTable } from "@/components/StandingsTable";
import { PlayerFlyInProvider, PlayerFlyInTrigger } from "@/components/PlayerFlyIn";
import { PositionBadge } from "@/components/PositionBadge";
import { COLOR_STYLE } from "@/components/teamColors";

/** Results of one tournament: final table, the admin's note on a tie, all matches and the teams. */
export default async function TournamentPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const me = await getCurrentMember(); // public page; null for visitors
  const tournament = getTournament(Number(id));
  if (!tournament) notFound();
  // Running tournaments are shown on the weekly page.
  if (tournament.status !== "CLOSED") return redirect({ href: "/week", locale });
  const t = await getTranslations();
  const format = await getFormatter();
  const season = getSeason(tournament.seasonId);
  const teams = getTeams(tournament.id);
  const matches = getMatches(tournament.id);
  const rows = getStandings(tournament.id, matches);
  const info = scheduleInfo(tournament, matches);
  const colors = new Map(teams.map((x) => [x.id, x.color]));
  const ranks = new Map(teams.map((x) => [x.id, x.finalRank]));
  const myTeam = me ? teams.find((x) => x.players.some((p) => p.memberId === me.id)) : undefined;
  const byRank = [...teams].sort((a, b) => (a.finalRank ?? 99) - (b.finalRank ?? 99));
  const winner = byRank.find((x) => x.finalRank === 1);
  const runnerUp = byRank.find((x) => x.finalRank === 2);
  const rule = pointsRule(teams.length);

  return (
    <PlayerFlyInProvider meId={me?.id ?? null}>
      <div className="space-y-4">
        <section className="card space-y-3">
          <div>
            <p className="text-sm text-slate-500">
              {season?.name} · {t("tournamentStatus.CLOSED")}
            </p>
            <h1 className="text-2xl font-bold capitalize">
              {format.dateTime(tournament.startsAt, { weekday: "long", day: "numeric", month: "numeric", year: "numeric" })}
            </h1>
            {tournament.location && <p className="text-sm text-slate-600">{tournament.location}</p>}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              { team: winner, medal: "🥇", label: t("results.winner"), pts: rule.win },
              { team: runnerUp, medal: "🥈", label: t("results.runnerUp"), pts: rule.runnerUp },
            ].map(({ team, medal, label, pts }) =>
              team ? (
                <div key={label} className={`flex items-center gap-3 rounded-xl px-4 py-3 ${COLOR_STYLE[team.color].strip} ${COLOR_STYLE[team.color].text}`}>
                  <span className="text-3xl" aria-hidden>{medal}</span>
                  <div>
                    <p className="text-xs uppercase tracking-wide opacity-80">{label}</p>
                    <p className="text-lg font-bold">{t("teams.teamName", { color: t(`colors.${team.color}`) })}</p>
                    <p className="text-xs opacity-90">{pts > 0 ? t("results.pointsEach", { pts: `+${pts}` }) : t("results.noPoints")}</p>
                  </div>
                </div>
              ) : null,
            )}
          </div>
          {tournament.rankNote && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              <span className="font-medium">{t("results.rankNoteShown")}</span> {tournament.rankNote}
            </p>
          )}
        </section>

        <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
          <section className="card space-y-2 self-start">
            <h2 className="text-lg font-semibold">{t("results.finalTable")}</h2>
            <StandingsTable rows={rows} colors={colors} myTeamId={myTeam?.id} finalRanks={ranks} />
          </section>
          <section className="card space-y-2">
            <h2 className="text-lg font-semibold">{t("results.matchesTitle")}</h2>
            <MatchList matches={matches} myTeamId={myTeam?.id} pitches={info.settings.pitches} />
          </section>
        </div>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold">{t("week.teamsTitle")}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {byRank.map((team) => (
              <section key={team.id} className={`overflow-hidden rounded-xl border bg-white shadow-sm ${team === myTeam ? "border-pitch-600 ring-2 ring-pitch-600" : "border-slate-200"}`}>
                <div className={`flex items-center justify-between px-3 py-2 ${COLOR_STYLE[team.color].strip} ${COLOR_STYLE[team.color].text}`}>
                  <h3 className="font-semibold">{t("teams.teamName", { color: t(`colors.${team.color}`) })}</h3>
                  {team.finalRank && <span className="text-sm">{t("results.place", { n: team.finalRank })}</span>}
                </div>
                <ul className="divide-y divide-slate-100 px-3 py-1 text-sm">
                  {team.players.map((p) => (
                    <li key={p.registrationId} className={`flex items-center gap-2 py-1 ${p.absent ? "opacity-50" : ""}`}>
                      <span className="min-w-0 flex-1 truncate">
                        {p.memberId ? <PlayerFlyInTrigger id={p.memberId} name={p.name} /> : p.name}
                        {p.isLead && <span className="ml-1 rounded bg-pitch-100 px-1 text-[10px] font-semibold text-pitch-700">LEAD</span>}
                          {p.absent && <span className="ml-1 rounded bg-red-100 px-1 text-[10px] text-red-800">{t("attendance.noShowShort")}</span>}
                        {p.isGuest && <span className="ml-1 rounded bg-sky-100 px-1 text-[10px] text-sky-800">{t("week.guest")}</span>}
                      </span>
                      <PositionBadge position={p.position} className="text-xs text-slate-600" />
                    </li>
                  ))}
                  {team.extras.map((e) => (
                    <li key={`x${e.memberId}`} className="flex items-center gap-2 py-1.5">
                      <span className="min-w-0 flex-1 truncate">
                        <span className="mr-1 font-bold text-pitch-700" aria-hidden>+</span>
                        <PlayerFlyInTrigger id={e.memberId} name={e.name} />
                        <span className="ml-1 rounded bg-pitch-100 px-1 text-[10px] text-pitch-800">{t("attendance.extraShort")}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                <Link href={`/teams/${team.id}`} className="block border-t border-slate-100 px-3 py-2 text-sm font-medium text-pitch-700 hover:bg-pitch-50">
                  ⚽ {t("formation.open")} →
                </Link>
              </section>
            ))}
          </div>
        </section>
        <Link href="/leaderboard" className="btn-secondary">{t("nav.leaderboard")}</Link>
      </div>
    </PlayerFlyInProvider>
  );
}
