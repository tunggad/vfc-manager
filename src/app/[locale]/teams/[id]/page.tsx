import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { getCurrentMember } from "@/server/auth";
import { canEditFormation, FORMATION_VISIBLE, getTeamFormation } from "@/server/formations";
import { FormationBoard } from "@/components/FormationBoard";
import { ShareButton } from "@/components/ShareButton";
import { COLOR_STYLE } from "@/components/teamColors";
import { TeamDot } from "@/components/TeamDot";
import { PlayerFlyInProvider } from "@/components/PlayerFlyIn";
import { AttendanceEditor } from "@/components/AttendanceEditor";
import { getAttendance } from "@/server/attendance";

/** A team's formation: everyone can see it; the team's LEADs and admins can edit it. */
export default async function TeamPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const me = await getCurrentMember();
  // Visitors who are not signed in may look but not edit.
  const viewer = me ?? { id: -1, role: "STANDARD" as const };
  const f = getTeamFormation(Number(id));
  if (!f || (!FORMATION_VISIBLE.includes(f.status) && viewer.role !== "ADMIN")) notFound();
  const t = await getTranslations();
  const format = await getFormatter();
  const teamName = t("teams.teamName", { color: t(`colors.${f.color}`) });
  const style = COLOR_STYLE[f.color];
  const mine = f.players.some((p) => p.memberId === viewer.id);
  const canEdit = canEditFormation(viewer, f);
  const attendance = f.status === "LIVE" || f.status === "CLOSED" ? getAttendance(f.teamId, viewer) : null;
  const absentNames = attendance?.roster.filter((r) => r.absent).map((r) => r.name) ?? [];

  return (
    <div className="space-y-4">
      {f.siblings.length > 1 && (
        <nav className="flex flex-wrap gap-1.5 text-sm" aria-label={t("week.teamsTitle")}>
          {f.siblings.map((s) => (
            <Link
              key={s.id}
              href={`/teams/${s.id}`}
              aria-current={s.id === f.teamId ? "page" : undefined}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 ${s.id === f.teamId ? "bg-slate-800 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"}`}
            >
              <TeamDot color={s.color} /> {t(`colors.${s.color}`)}
            </Link>
          ))}
        </nav>
      )}
      <section className="card space-y-4 p-0">
        <div className={`flex flex-wrap items-center justify-between gap-2 rounded-t-xl px-4 py-3 ${style.strip} ${style.text}`}>
          <div>
            <h1 className="text-xl font-bold">{teamName}</h1>
            <p className="text-sm opacity-90">
              <span className="capitalize">{format.dateTime(f.startsAt, { weekday: "long", day: "numeric", month: "numeric" })}</span> ·{" "}
              {t("teams.playersN", { count: f.players.length })}
              {mine && ` · ${t("formation.yourTeam")}`}
            </p>
          </div>
          <ShareButton path={`/${locale}/f/${f.shareId}`} title={teamName} labels={{ share: t("formation.share"), copied: t("common.copied") }} />
        </div>
        <div className="space-y-2 px-4 pb-4">
          <p className="text-sm text-slate-500">
            {f.isProposal
              ? t("formation.proposal")
              : t("formation.savedBy", {
                  template: f.lineup.template === "custom" ? t("formation.custom") : f.lineup.template,
                  name: f.updatedBy ?? "?",
                  when: f.updatedAt ? format.dateTime(f.updatedAt, { weekday: "short", hour: "2-digit", minute: "2-digit" }) : "",
                })}
          </p>
          <PlayerFlyInProvider meId={me?.id ?? null}>
            <FormationBoard teamId={f.teamId} players={f.players} lineup={f.lineup} version={f.version} isProposal={f.isProposal} canEdit={canEdit} />
          </PlayerFlyInProvider>
          <p className="text-xs text-slate-500">{t("formation.viewHint")}</p>
          {!canEdit && mine && f.status !== "CLOSED" && <p className="text-xs text-slate-500">{t("formation.whoEdits")}</p>}
        </div>
      </section>
      {attendance && (
        <section className="card space-y-3">
          <div>
            <h2 className="text-lg font-semibold">{t("attendance.title")}</h2>
            <p className="text-sm text-slate-500">
              {attendance.confirmedBy
                ? t("attendance.confirmedBy", {
                    name: attendance.confirmedBy,
                    when: attendance.confirmedAt ? format.dateTime(attendance.confirmedAt, { weekday: "short", hour: "2-digit", minute: "2-digit" }) : "",
                  })
                : t("attendance.notConfirmed")}
            </p>
          </div>
          {attendance.canEdit ? (
            <>
              <p className="text-sm text-slate-600">{t("attendance.intro")}</p>
              <AttendanceEditor view={attendance} />
            </>
          ) : !attendance.complete ? (
            <p className="text-sm text-slate-600">{t("attendance.notYet")}</p>
          ) : (
            <div className="space-y-1 text-sm">
              <p>
                <span className="font-medium">{t("attendance.noShows")}:</span> {absentNames.length ? absentNames.join(", ") : "–"}
              </p>
              <p>
                <span className="font-medium">{t("attendance.extras")}:</span> {attendance.extras.length ? attendance.extras.map((e) => e.name).join(", ") : "–"}
              </p>
              {attendance.editable && <p className="text-xs text-slate-500">{t("attendance.whoEdits")}</p>}
            </div>
          )}
        </section>
      )}
      <Link href="/week" className="btn-secondary">← {t("nav.week")}</Link>
    </div>
  );
}
