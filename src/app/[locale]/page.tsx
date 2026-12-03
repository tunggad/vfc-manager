import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { requiredSets } from "@/domain/positions";
import { getCurrentMember } from "@/server/auth";
import { getPlayer, getSelfRatings } from "@/server/players";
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
        {player.scores.some((s) => s.total !== undefined) && (
          <p className="text-sm text-slate-500">{t("home.scoreHint")}</p>
        )}
        {!needsProfile && <AttributeRadars player={player} />}
      </section>
    </div>
  );
}
