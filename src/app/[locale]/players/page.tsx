import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { POSITION_LABEL } from "@/domain/positions";
import { getCurrentMember } from "@/server/auth";
import { listPlayers, publicPlayer } from "@/server/players";
import { getMyRatedIds } from "@/server/ratings";
import { CompactCard } from "@/components/PlayerCard";

export default async function PlayersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  // Public page; visitors who are not signed in see no height, weight or photos.
  const me = await getCurrentMember();
  const t = await getTranslations("players");
  const players = me ? listPlayers() : listPlayers().map(publicPlayer);
  const rated = me ? getMyRatedIds(me.id) : null;
  const others = players.filter((p) => p.id !== me?.id && p.positions.length > 0);
  const done = rated ? others.filter((p) => rated.skill.has(p.id)).length : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        {rated && <span className="text-sm text-slate-600">{t("progress", { done, total: others.length })}</span>}
      </div>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {players.map((p) => {
          const isMe = p.id === me?.id;
          return (
            <li key={p.id}>
              <Link
                href={`/players/${p.id}`}
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2 hover:border-pitch-600"
              >
                <CompactCard player={p} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{p.displayName}</p>
                  <p className="text-sm text-slate-600">
                    {p.scores.length === 0
                      ? t("noProfile")
                      : p.scores.map((s) => `${POSITION_LABEL[s.position]} ${s.total?.toFixed(1) ?? "–"}`).join(" · ")}
                  </p>
                </div>
                {rated && !isMe && p.positions.length > 0 && (
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${
                      rated.skill.has(p.id) ? "bg-pitch-100 text-pitch-700" : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {rated.skill.has(p.id) ? t("rated") : t("notRated")}
                  </span>
                )}
                {isMe && <span className="shrink-0 text-xs text-slate-500">{t("you")}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
