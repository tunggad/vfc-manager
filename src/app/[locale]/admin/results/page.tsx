import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { getCurrentMember } from "@/server/auth";
import { getCurrentTournament, getActiveSeason } from "@/server/tournaments";
import { getMatches, getStandings, hasResults, lastClosedTournament, scheduleInfo } from "@/server/matches";
import { getTeams } from "@/server/teams";
import { reopenTournament } from "@/server/actions/results";
import { allPlayed, podiumOptions } from "@/domain/standings";
import { ActionButton } from "@/components/ActionButton";
import { StandingsTable } from "@/components/StandingsTable";
import { CloseForm, ResultsEditor, ScheduleForm } from "./ResultsForms";
import { attendanceStatus } from "@/server/attendance";
import { TeamDot } from "@/components/TeamDot";

export default async function ResultsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const me = await getCurrentMember();
  if (!me) return redirect({ href: "/login", locale });
  if (me.role !== "ADMIN") return redirect({ href: "/", locale });
  const t = await getTranslations();
  const format = await getFormatter();

  const tournament = getCurrentTournament();
  const playing = tournament && (tournament.status === "PUBLISHED" || tournament.status === "LIVE");

  if (!tournament || !playing) {
    // Nothing to enter: offer to reopen the last closed tournament when that is possible.
    const last = tournament ? null : lastClosedTournament();
    const season = getActiveSeason();
    const canReopen = last && season && last.seasonId === season.id;
    return (
      <section className="card space-y-3">
        <h1 className="text-2xl font-bold">{t("results.title")}</h1>
        <p className="text-slate-600">{tournament ? t("results.notYet") : t("results.nothing")}</p>
        {tournament && <Link href="/admin/teams" className="btn-secondary">{t("nav.teams")}</Link>}
        {last && (
          <div className="space-y-2 border-t border-slate-200 pt-3">
            <p className="text-sm text-slate-600">
              {t("results.lastClosed", { date: format.dateTime(last.startsAt, { weekday: "short", day: "numeric", month: "numeric" }) })}{" "}
              <Link href={`/tournaments/${last.id}`} className="text-pitch-700 hover:underline">{t("results.view")}</Link>
            </p>
            {canReopen && (
              <>
                <ActionButton action={reopenTournament.bind(null, last.id)} confirm={t("results.reopenConfirm")}>
                  {t("results.reopen")}
                </ActionButton>
                <p className="text-xs text-slate-500">{t("results.reopenHint")}</p>
              </>
            )}
          </div>
        )}
      </section>
    );
  }

  const matches = getMatches(tournament.id);
  const teams = getTeams(tournament.id);
  const colors = new Map(teams.map((x) => [x.id, x.color]));
  const rows = getStandings(tournament.id, matches);
  const info = scheduleInfo(tournament, matches);
  const started = hasResults(matches);
  const done = allPlayed(matches);
  const entered = matches.filter((m) => m.homeGoals !== null).length;
  const podium = podiumOptions(rows);
  const hm = { hour: "2-digit", minute: "2-digit" } as const;

  return (
    <div className="space-y-4">
      <section className="card space-y-1">
        <p className="text-sm text-slate-500">
          <span className="capitalize">{format.dateTime(tournament.startsAt, { weekday: "long", day: "numeric", month: "numeric" })}</span> ·{" "}
          {t(`tournamentStatus.${tournament.status}`)}
        </p>
        <h1 className="text-2xl font-bold">{t("results.title")}</h1>
        <p className="text-sm text-slate-600">
          {t("results.summary", {
            teams: teams.length,
            matches: matches.length,
            minutes: info.minutes,
            from: format.dateTime(tournament.startsAt, hm),
            to: format.dateTime(new Date(info.endMs), hm),
          })}
        </p>
        {info.late && <p className="text-sm text-amber-800">{t("results.late", { end: format.dateTime(tournament.endsAt!, hm) })}</p>}
      </section>

      {!started && (
        <section className="card space-y-3">
          <h2 className="text-lg font-semibold">{t("results.scheduleTitle")}</h2>
          <ScheduleForm tournamentId={tournament.id} settings={info.settings} autoMinutes={info.minutes} />
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <section className="card space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">{t("results.matchesTitle")}</h2>
            <span className="text-sm text-slate-500">{t("results.entered", { n: entered, total: matches.length })}</span>
          </div>
          <p className="text-xs text-slate-500">{t("results.entryHint")}</p>
          <ResultsEditor matches={matches} pitches={info.settings.pitches} />
        </section>
        <section className="card space-y-2 self-start">
          <h2 className="text-lg font-semibold">{t("results.tableTitle")}</h2>
          <StandingsTable rows={rows} colors={colors} />
          <p className="text-xs text-slate-500">{t("results.tieRules")}</p>
        </section>
      </div>

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold">{t("results.closeTitle")}</h2>
        <div className="space-y-1">
          <p className="text-sm font-medium">{t("attendance.statusTitle")}</p>
          <ul className="grid gap-1 text-sm sm:grid-cols-2">
            {attendanceStatus(tournament.id).map((a) => (
              <li key={a.teamId} className="flex items-center gap-2">
                <TeamDot color={a.color} />
                <Link href={`/teams/${a.teamId}`} className="hover:underline">{t(`colors.${a.color}`)}</Link>
                <span className={a.confirmedBy ? "text-pitch-700" : "text-amber-700"}>
                  {a.confirmedBy
                    ? `✓ ${t("attendance.statusConfirmed", { name: a.confirmedBy, absent: a.absent, extras: a.extras })}`
                    : t("attendance.statusOpen")}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-slate-500">{t("attendance.statusHint")}</p>
        </div>
        {done ? (
          <CloseForm
            tournamentId={tournament.id}
            firstOptions={podium.first}
            secondOptions={Object.fromEntries(podium.first.map((f) => [f, podium.secondFor(f)]))}
            colors={Object.fromEntries(colors)}
            pointsHint={teams.length >= 4 ? t("results.closeHint") : t("results.closeHintSmall", { teams: teams.length })}
          />
        ) : (
          <p className="text-sm text-slate-600">{t("results.closeWhenDone", { n: matches.length - entered })}</p>
        )}
      </section>
    </div>
  );
}
