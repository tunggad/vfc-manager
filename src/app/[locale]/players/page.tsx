import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { POSITION_LABEL } from "@/domain/positions";
import { getCurrentMember } from "@/server/auth";
import { listPlayers } from "@/server/players";
import { CompactCard } from "@/components/PlayerCard";

export default async function PlayersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  if (!(await getCurrentMember())) return redirect({ href: "/login", locale });
  const t = await getTranslations("players");
  const players = listPlayers();

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {players.map((p) => (
          <li key={p.id} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2">
            <CompactCard player={p} />
            <div className="min-w-0">
              <p className="truncate font-semibold">{p.displayName}</p>
              <p className="text-sm text-slate-600">
                {p.scores.length === 0
                  ? t("noProfile")
                  : p.scores.map((s) => `${POSITION_LABEL[s.position]} ${s.total?.toFixed(1) ?? "–"}`).join(" · ")}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
