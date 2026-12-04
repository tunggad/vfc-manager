import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { evaluate, suggestTeams, type TeamPlan } from "@/domain/balancer";
import { getCurrentMember } from "@/server/auth";
import { socialLookupFor } from "@/server/ratings";
import { builderPlayers, getTeams, lastWeekPairs, publicStats } from "@/server/teams";
import { getCurrentTournament } from "@/server/tournaments";
import { TeamBuilder, type InitialTeam } from "./TeamBuilder";
import { PlayerFlyInProvider } from "@/components/PlayerFlyIn";

export default async function TeamsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const me = await getCurrentMember();
  if (!me) return redirect({ href: "/login", locale });
  if (me.role !== "ADMIN") return redirect({ href: "/", locale });

  const t = await getTranslations();
  const format = await getFormatter();
  const tournament = getCurrentTournament();
  const buildable = tournament && ["OPEN", "DRAFT", "PUBLISHED"].includes(tournament.status);
  if (!tournament || !buildable) {
    return (
      <section className="card space-y-2">
        <h1 className="text-2xl font-bold">{t("teams.title")}</h1>
        <p className="text-slate-600">{tournament ? t("teams.notNow") : t("week.none")}</p>
        <Link href="/admin/season" className="btn-secondary">{t("nav.season")}</Link>
      </section>
    );
  }

  const { players, input, together } = builderPlayers(tournament.id);
  const known = new Set(input.map((p) => p.id));

  // Saved teams, matched against the current list: players who left are dropped,
  // new players start unassigned.
  const saved = getTeams(tournament.id);
  const initialTeams: InitialTeam[] = saved.map((team) => ({
    color: team.color,
    players: team.players
      .filter((p) => known.has(p.registrationId))
      .map((p) => ({ playerId: p.registrationId, position: p.position })),
  }));
  const placed = new Set(initialTeams.flatMap((team) => team.players.map((p) => p.playerId)));
  const changedSinceSave = saved.length > 0 && (placed.size !== input.length || saved.some((s) => s.players.some((p) => !known.has(p.registrationId))));

  let initialStats = null;
  if (initialTeams.length) {
    const plan: TeamPlan[] = initialTeams.map((team) => team.players);
    const memberIds = input.flatMap((p) => (p.memberId ? [p.memberId] : []));
    const ev = evaluate(input, plan, { social: socialLookupFor(memberIds), lastWeekPairs: lastWeekPairs(tournament), togetherPairs: together });
    initialStats = { stats: ev.stats.map(publicStats), cost: ev.cost };
  }

  const when = format.dateTime(tournament.startsAt, { weekday: "long", day: "numeric", month: "numeric" });

  return (
    <div className="space-y-4">
      <section className="card space-y-1">
        <p className="text-sm text-slate-500">
          <span className="capitalize">{when}</span> · {t(`tournamentStatus.${tournament.status}`)}
        </p>
        <h1 className="text-2xl font-bold">{t("teams.title")}</h1>
        <p className="text-sm text-slate-600">{t("teams.intro")}</p>
        {tournament.status === "OPEN" && <p className="text-sm text-amber-800">{t("teams.openHint")}</p>}
        {changedSinceSave && <p className="text-sm text-amber-800">{t("teams.listChanged")}</p>}
        {players.some((p) => p.positions.length === 0) && <p className="text-sm text-red-700">{t("teams.noPositionPlayers")}</p>}
      </section>
      <PlayerFlyInProvider meId={me.id}>
        <TeamBuilder
          tournamentId={tournament.id}
          status={tournament.status as "OPEN" | "DRAFT" | "PUBLISHED"}
          players={players.filter((p) => p.positions.length > 0)}
          suggested={suggestTeams(input.length)}
          initialTeams={initialTeams}
          initialStats={initialStats}
        />
      </PlayerFlyInProvider>
    </div>
  );
}
