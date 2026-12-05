import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCurrentMember } from "@/server/auth";
import { logout } from "@/server/actions/auth";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { MobileMenu, type NavItem } from "./MobileMenu";

export async function Header() {
  const me = await getCurrentMember();
  const t = await getTranslations();

  const items: NavItem[] = me
    ? [
        { href: "/", label: t("nav.home") },
        { href: "/week", label: t("nav.week") },
        { href: "/players", label: t("nav.players") },
        { href: "/leaderboard", label: t("nav.leaderboard") },
      ]
    : [
        { href: "/week", label: t("nav.week") },
        { href: "/players", label: t("nav.players") },
        { href: "/leaderboard", label: t("nav.leaderboard") },
      ];
  const adminItems: NavItem[] =
    me?.role === "ADMIN"
      ? [
          { href: "/admin/members", label: t("nav.members") },
          { href: "/admin/season", label: t("nav.season") },
          { href: "/admin/teams", label: t("nav.teams") },
          { href: "/admin/results", label: t("nav.results") },
        ]
      : [];

  return (
    <header className="sticky top-0 z-20 bg-pitch-900 text-white shadow">
      <div className="relative mx-auto flex max-w-5xl items-center gap-x-3 px-4 py-2 lg:gap-x-4 lg:py-3">
        {/* below 1024 px: burger menu top-left (all admin links need about 950 px in a row) */}
        <MobileMenu items={items} adminItems={adminItems} labels={{ menu: t("nav.menu"), close: t("common.close"), admin: t("nav.admin") }} />
        <Link href="/" className="whitespace-nowrap text-lg font-bold tracking-wide">
          ⚽ {t("common.appName")}
        </Link>
        <nav className="hidden gap-x-3 whitespace-nowrap text-sm lg:flex">
          {[...items, ...adminItems].map((i) => (
            <Link key={i.href} href={i.href} className="hover:underline">
              {i.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 text-sm lg:gap-3">
          <LanguageSwitcher />
          {me ? (
            <form action={logout}>
              <button className="whitespace-nowrap rounded-md px-2 py-1 hover:bg-white/10">{t("common.logout")}</button>
            </form>
          ) : (
            <Link href="/login" className="whitespace-nowrap rounded-md px-2 py-1 hover:bg-white/10">
              {t("login.title")}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
