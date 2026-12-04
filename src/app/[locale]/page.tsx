import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { requiredSets } from "@/domain/positions";
import { getCurrentMember } from "@/server/auth";
import { getPlayer, getSelfRatings } from "@/server/players";
import { getActiveSeason, getCurrentTournament, getMyEntry } from "@/server/tournaments";
import { seasonLeaderboard } from "@/server/matches";
import { teamOfMember } from "@/server/teams";
import { COLOR_STYLE } from "@/components/teamColors";
import { PlayerCard } from "@/components/PlayerCard";
import { AttributeRadars } from "@/components/AttributeRadars";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const me = await getCurrentMember();
  if (!me) return redirect({ href: "/login", locale });
  const t = await getTranslations();
  const player = getPlayer(me.id)!;
  const self = getSelfRatings(me.id);
  const needsProfile = player.positions.length === 0;
  const needsEval = !needsProfile && requiredSets(player.positions).some((s) => !self[s]);
  const format = await getFormatter();
  const tournament = getCurrentTournament();
  const myEntry = tournament ? getMyEntry(tournament.id, me.id) : null;
  const myTeam = tournament?.status === "PUBLISHED" || tournament?.status === "LIVE" ? teamOfMember(tournament.id, me.id) : null;
  const season = getActiveSeason();
  const mySeason = season ? seasonLeaderboard(season.id).find((r) => r.memberId === me.id) : undefined;

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
      <PlayerCard player={player} />
      <section className="card w-full flex-1 space-y-4">
        <div>
          <h1 className="text-2xl font-bold">{t("home.welcome", { name: me.displayName })}</h1>
          <p className="text-slate-600">{t("home.role", { role: t(`roles.${me.role}`) })}</p>
        </div>
        {needsProfile && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">{t("home.needsProfile")}</p>}
        {needsEval && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">{t("home.needsEval")}</p>}
        <div className="flex flex-wrap gap-2">
          <Link href="/me/profile" className={needsProfile ? "btn" : "btn-secondary"}>{t("home.editProfile")}</Link>
          {!needsProfile && (
            <Link href="/me/evaluation" className={needsEval ? "btn" : "btn-secondary"}>{t("home.selfEvaluation")}</Link>
          )}
        </div>
        {tournament && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-pitch-100 bg-pitch-50 p-3">
            <div>
              <p className="font-semibold">
                {t("home.weekTitle")}:{" "}
                {format.dateTime(tournament.startsAt, { weekday: "short", day: "numeric", month: "numeric" })},{" "}
                {format.dateTime(tournament.startsAt, { hour: "2-digit", minute: "2-digit" })}
                {tournament.endsAt && `–${format.dateTime(tournament.endsAt, { hour: "2-digit", minute: "2-digit" })}`}
              </p>
              {myTeam ? (
                <p className="flex items-center gap-2 text-sm font-medium text-slate-800">
                  <span className={`inline-block h-3.5 w-3.5 rounded-full border-2 ${COLOR_STYLE[myTeam.color].swatch}`} aria-hidden />
                  {t("home.yourTeam", { team: t(`colors.${myTeam.color}`) })}
                  <Link href={`/teams/${myTeam.id}`} className="font-normal text-pitch-700 hover:underline">{t("formation.open")} →</Link>
                </p>
              ) : (
                <p className="text-sm text-slate-600">
                  {myEntry?.status === "IN" ? t("week.statusIn") : myEntry?.status === "WAITLIST" ? t("week.statusWaitShort") : t("week.statusNone")}
                </p>
              )}
            </div>
            <Link href="/week" className={myEntry && myEntry.status !== "OUT" ? "btn-secondary" : "btn"}>{t("home.weekOpen")}</Link>
          </div>
        )}
        {season && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3">
            <p className="text-sm">
              <span className="font-semibold">{season.name}:</span>{" "}
              {mySeason
                ? t("home.seasonPoints", { points: mySeason.points, rank: mySeason.rank, wins: mySeason.wins, played: mySeason.played })
                : t("home.seasonNone")}
            </p>
            <Link href="/leaderboard" className="text-sm text-pitch-700 hover:underline">{t("nav.leaderboard")}</Link>
          </div>
        )}
        {player.scores.some((s) => s.total !== undefined) && (
          <p className="text-sm text-slate-500">{t("home.scoreHint")}</p>
        )}
        {!needsProfile && <AttributeRadars player={player} />}
      </section>
    </div>
  );
}
