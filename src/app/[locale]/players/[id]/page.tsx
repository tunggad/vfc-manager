import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { attrsOf, requiredSets } from "@/domain/positions";
import { PROVISIONAL_BELOW } from "@/domain/scoring";
import { getCurrentMember } from "@/server/auth";
import { getPlayer } from "@/server/players";
import { getMyRatingsFor } from "@/server/ratings";
import { PlayerCard } from "@/components/PlayerCard";
import { SkillRatingForm } from "./SkillRatingForm";
import { SocialRating } from "./SocialRating";

export default async function PlayerPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const me = await getCurrentMember();
  if (!me) return redirect({ href: "/login", locale });
  if (!/^\d+$/.test(id)) notFound();
  const player = getPlayer(Number(id));
  if (!player) notFound();
  const t = await getTranslations();
  const isMe = player.id === me.id;
  const sets = requiredSets(player.positions);
  const mine = isMe ? null : getMyRatingsFor(me.id, player.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
        <PlayerCard player={player} />
        <section className="card w-full flex-1 space-y-4">
          <h1 className="text-2xl font-bold">{player.displayName}</h1>
          {sets.length === 0 && <p className="text-slate-600">{t("players.noProfile")}</p>}
          {sets.map((s) => (
            <div key={s} className="space-y-2">
              <div className="flex items-baseline justify-between">
                <h2 className="font-semibold">{t(`eval.set_${s}`)}</h2>
                <span className="text-xs text-slate-500">{t("rate.ratedBy", { count: player.peerCounts[s] ?? 0 })}</span>
              </div>
              {(player.peerCounts[s] ?? 0) < PROVISIONAL_BELOW ? (
                <p className="rounded-lg bg-slate-100 p-2 text-sm text-slate-600">
                  {t("rate.detailsHidden", { min: PROVISIONAL_BELOW })}
                </p>
              ) : attrsOf(s).map((a) => {
                const v = player.attributes[s]?.[a];
                return (
                  <div key={a} className="flex items-center gap-3 text-sm">
                    <span className="w-40 shrink-0 truncate">{t(`attrs.${a}`)}</span>
                    <div className="h-2 flex-1 rounded-full bg-slate-200">
                      {v !== undefined && (
                        <div className="h-2 rounded-full bg-pitch-600" style={{ width: `${((v - 1) / 4) * 100}%` }} />
                      )}
                    </div>
                    <span className="w-8 text-right tabular-nums">{v?.toFixed(1) ?? "–"}</span>
                  </div>
                );
              })}
            </div>
          ))}
          {isMe && <Link href="/me/evaluation" className="btn-secondary">{t("home.selfEvaluation")}</Link>}
        </section>
      </div>

      {mine && sets.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-2">
          <SkillRatingForm rateeId={player.id} sets={sets} initial={mine.skill} />
          <SocialRating rateeId={player.id} name={player.displayName} initial={mine.social} />
        </div>
      )}
    </div>
  );
}
