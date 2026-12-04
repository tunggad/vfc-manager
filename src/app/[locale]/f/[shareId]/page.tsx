import type { Metadata } from "next";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { FORMATION_VISIBLE, getTeamFormation, teamIdByShareId } from "@/server/formations";
import { FormationBoard } from "@/components/FormationBoard";
import { COLOR_STYLE } from "@/components/teamColors";

type Params = { params: Promise<{ locale: string; shareId: string }> };

function load(shareId: string) {
  const id = teamIdByShareId(shareId);
  const f = id ? getTeamFormation(id) : null;
  return f && FORMATION_VISIBLE.includes(f.status) ? f : null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { shareId } = await params;
  const f = load(shareId);
  if (!f) return {};
  const t = await getTranslations();
  const format = await getFormatter();
  const title = `${t("teams.teamName", { color: t(`colors.${f.color}`) })} · ${format.dateTime(f.startsAt, { day: "numeric", month: "numeric" })}`;
  return { title, openGraph: { title, description: t("formation.shareDescription") } };
}

/** Public shared formation (no login). Read-only. */
export default async function SharedFormationPage({ params }: Params) {
  const { locale, shareId } = await params;
  setRequestLocale(locale);
  const f = load(shareId);
  if (!f) notFound();
  const t = await getTranslations();
  const format = await getFormatter();
  const style = COLOR_STYLE[f.color];
  return (
    <div className="mx-auto max-w-md space-y-4">
      <section className="card space-y-4 p-0">
        <div className={`rounded-t-xl px-4 py-3 ${style.strip} ${style.text}`}>
          <h1 className="text-xl font-bold">{t("teams.teamName", { color: t(`colors.${f.color}`) })}</h1>
          <p className="text-sm capitalize opacity-90">{format.dateTime(f.startsAt, { weekday: "long", day: "numeric", month: "numeric", year: "numeric" })}</p>
        </div>
        <div className="px-4 pb-4">
          <FormationBoard teamId={f.teamId} players={f.players} lineup={f.lineup} version={f.version} isProposal={f.isProposal} canEdit={false} />
        </div>
      </section>
      <p className="text-center text-sm">
        <Link href="/leaderboard" className="text-pitch-700 hover:underline">{t("nav.leaderboard")}</Link>
      </p>
    </div>
  );
}
