import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getCurrentMember } from "@/server/auth";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const me = await getCurrentMember();
  if (!me) return redirect({ href: "/login", locale });
  const t = await getTranslations();

  return (
    <section className="card space-y-2">
      <h1 className="text-2xl font-bold">{t("home.welcome", { name: me.displayName })}</h1>
      <p className="text-slate-600">{t("home.role", { role: t(`roles.${me.role}`) })}</p>
      <p className="text-slate-600">{t("home.comingSoon")}</p>
    </section>
  );
}
