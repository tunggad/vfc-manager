import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCurrentMember } from "@/server/auth";
import { logout } from "@/server/actions/auth";
import { LanguageSwitcher } from "./LanguageSwitcher";

export async function Header() {
  const me = await getCurrentMember();
  const t = await getTranslations();

  return (
    <header className="sticky top-0 z-10 bg-pitch-900 text-white shadow">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <Link href="/" className="text-lg font-bold tracking-wide">
          ⚽ {t("common.appName")}
        </Link>
        {me && (
          <nav className="order-last -mx-4 flex w-full gap-4 overflow-x-auto whitespace-nowrap px-4 pb-1 text-sm sm:order-none sm:mx-0 sm:w-auto sm:gap-3 sm:px-0 sm:pb-0">
            <Link href="/" className="hover:underline">{t("nav.home")}</Link>
            <Link href="/week" className="hover:underline">{t("nav.week")}</Link>
            <Link href="/players" className="hover:underline">{t("nav.players")}</Link>
            <Link href="/leaderboard" className="hover:underline">{t("nav.leaderboard")}</Link>
            {me.role === "ADMIN" && (
              <>
                <Link href="/admin/members" className="hover:underline">{t("nav.members")}</Link>
                <Link href="/admin/season" className="hover:underline">{t("nav.season")}</Link>
                <Link href="/admin/teams" className="hover:underline">{t("nav.teams")}</Link>
                <Link href="/admin/results" className="hover:underline">{t("nav.results")}</Link>
              </>
            )}
          </nav>
        )}
        {!me && (
          <nav className="text-sm">
            <Link href="/leaderboard" className="hover:underline">{t("nav.leaderboard")}</Link>
          </nav>
        )}
        <div className="ml-auto flex items-center gap-3 text-sm">
          <LanguageSwitcher />
          {me && (
            <form action={logout}>
              <button className="rounded-md px-2 py-1 hover:bg-white/10">{t("common.logout")}</button>
            </form>
          )}
        </div>
      </div>
    </header>
  );
}
