import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requiredSets } from "@/domain/positions";
import { getCurrentMember } from "@/server/auth";
import { getPlayer, publicPlayer } from "@/server/players";
import { getMyRatingsFor } from "@/server/ratings";
import { PlayerCard } from "@/components/PlayerCard";
import { AttributeRadars } from "@/components/AttributeRadars";
import { SkillRatingForm } from "./SkillRatingForm";
import { SocialRating } from "./SocialRating";

export default async function PlayerPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  // Public page; visitors who are not signed in see no height, weight or photos and cannot rate.
  const me = await getCurrentMember();
  if (!/^\d+$/.test(id)) notFound();
  const found = getPlayer(Number(id));
  if (!found) notFound();
  const player = me ? found : publicPlayer(found);
  const t = await getTranslations();
  const isMe = player.id === me?.id;
  const sets = requiredSets(player.positions);
  const mine = !me || isMe ? null : getMyRatingsFor(me.id, player.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
        <PlayerCard player={player} />
        <section className="card w-full flex-1 space-y-4">
          <h1 className="text-2xl font-bold">{player.displayName}</h1>
          {sets.length === 0 && <p className="text-slate-600">{t("players.noProfile")}</p>}
          <AttributeRadars player={player} />
          {isMe && <Link href="/me/evaluation" className="btn-secondary">{t("home.selfEvaluation")}</Link>}
        </section>
      </div>

      {mine && sets.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-2">
          <SkillRatingForm rateeId={player.id} name={player.displayName} sets={sets} initial={mine.skill} />
          <SocialRating rateeId={player.id} name={player.displayName} initial={mine.social} />
        </div>
      )}
    </div>
  );
}
