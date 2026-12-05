import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getDb } from "@/db/client";
import { members } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { POSITION_LABEL, POSITIONS } from "@/domain/positions";
import { adminCanEdit, registrationOpen, waitlistPlace } from "@/domain/registration";
import { getCurrentMember } from "@/server/auth";
import { getActiveSeason, getCurrentTournament, getEntries, type Entry } from "@/server/tournaments";
import { promoteEntry, register, withdraw } from "@/server/actions/tournaments";
import { ActionButton } from "@/components/ActionButton";
import { PlayerFlyInProvider, PlayerFlyInTrigger } from "@/components/PlayerFlyIn";
import { PositionBadge } from "@/components/PositionBadge";
import { GuestForm } from "./GuestForm";
import { AdminAddMember } from "./AdminAddMember";
import { RemoveEntryButton } from "./RemoveEntryButton";
import { getTeams } from "@/server/teams";
import { COLOR_STYLE } from "@/components/teamColors";
import { TeamMetrics } from "@/components/TeamMetrics";
import { GroupChip, groupStyle } from "@/components/groupColors";
import { GROUP_MAX, groupLabels } from "@/domain/together";
import { AdminTogether, TogetherPicker } from "./Together";
import { getMatches, getStandings, lastClosedTournament, scheduleInfo } from "@/server/matches";
import { MatchList } from "@/components/MatchList";
import { StandingsTable } from "@/components/StandingsTable";


export default async function WeekPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  // Public page: visitors who are not signed in see everything but cannot act; removal reasons stay members-only.
  const me = await getCurrentMember();
  const t = await getTranslations();
  const format = await getFormatter();
  const isAdmin = me?.role === "ADMIN";

  const tournament = getCurrentTournament();
  if (!tournament) {
    const last = lastClosedTournament();
    return (
      <section className="card space-y-3">
        <h1 className="text-2xl font-bold">{t("week.title")}</h1>
        <p className="text-slate-600">{t("week.none")}</p>
        <div className="flex flex-wrap gap-2">
          {last && (
            <Link href={`/tournaments/${last.id}`} className="btn-secondary">
              {t("week.lastResults", { date: format.dateTime(last.startsAt, { day: "numeric", month: "numeric" }) })}
            </Link>
          )}
          <Link href="/leaderboard" className="btn-secondary">{t("nav.leaderboard")}</Link>
          {isAdmin && <Link href="/admin/season" className="btn-secondary">{t("week.noneAdmin")}</Link>}
        </div>
      </section>
    );
  }

  const season = getActiveSeason();
  const entries = getEntries(tournament.id);
  const queue = entries.map((e) => ({ id: e.id, status: e.status, queuedAt: e.queuedAt }));
  const inList = entries.filter((e) => e.status === "IN");
  const waitList = entries.filter((e) => e.status === "WAITLIST");
  const removedList = entries.filter((e) => e.removed).sort((a, b) => b.removed!.at - a.removed!.at);
  const mine = me ? entries.find((e) => e.memberId === me.id) : undefined;
  // "Play together" groups among the players still on the list.
  const listed = entries.filter((e) => e.status !== "OUT");
  const labels = groupLabels(listed);
  const groupOf = (e: Entry) => (e.group !== null ? labels.get(e.group) ?? null : null);
  const groups = [...labels.entries()].map(([id, l]) => ({ id, ...l, members: listed.filter((e) => e.group === id) }));
  const open = registrationOpen(tournament);
  const adminEdit = isAdmin && adminCanEdit(tournament);
  // Teams, fixtures and table are shown from publishing until the tournament is closed.
  const published = tournament.status === "PUBLISHED" || tournament.status === "LIVE";
  const teams = published ? getTeams(tournament.id) : [];
  const matchList = published ? getMatches(tournament.id) : [];
  const table = published && matchList.length ? getStandings(tournament.id, matchList) : [];
  const schedule = scheduleInfo(tournament, matchList);
  const lineTeams = teams.filter((team) => team.defense !== null && team.offense !== null);
  const avgDef = lineTeams.reduce((a, team) => a + team.defense!, 0) / Math.max(lineTeams.length, 1);
  const avgOff = lineTeams.reduce((a, team) => a + team.offense!, 0) / Math.max(lineTeams.length, 1);
  const per8 = (team: (typeof teams)[number]) => (team.power * 8) / Math.max(team.players.length, 1);
  const avgPower = teams.reduce((a, team) => a + per8(team), 0) / Math.max(teams.length, 1);
  const metricLabels = {
    power: t("teams.power"),
    defense: t("teams.defense"),
    offense: t("teams.offense"),
    defenseShort: t("teams.defenseShort"),
    offenseShort: t("teams.offenseShort"),
    morale: {
      title: t("teams.morale"),
      short: t("teams.moraleShort"),
      good: t("teams.moraleGood"),
      ok: t("teams.moraleOk"),
      low: t("teams.moraleLow"),
      none: t("teams.moraleNone"),
    },
  };
  const myTeam = me ? teams.find((team) => team.players.some((p) => p.memberId === me.id)) : undefined;

  const byPosition = POSITIONS.map((p) => [p, inList.filter((e) => e.positions[0] === p).length] as const);
  const registeredIds = new Set(entries.filter((e) => e.memberId && e.status !== "OUT").map((e) => e.memberId));
  const candidates = adminEdit
    ? getDb()
        .select({ id: members.id, name: members.displayName })
        .from(members)
        .where(eq(members.status, "ACTIVE"))
        .orderBy(asc(members.displayName))
        .all()
        .filter((m) => !registeredIds.has(m.id))
    : [];

  const when = format.dateTime(tournament.startsAt, { weekday: "long", day: "numeric", month: "numeric", year: "numeric" });
  const hm = { hour: "2-digit", minute: "2-digit" } as const;
  const time = tournament.endsAt
    ? `${format.dateTime(tournament.startsAt, hm)}–${format.dateTime(tournament.endsAt, hm)}`
    : format.dateTime(tournament.startsAt, hm);
  const deadline = format.dateTime(tournament.regDeadline, { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });

  const row = (e: Entry, i: number) => {
    const canRemove = !!me && (adminEdit || (e.isGuest && e.invitedBy === me.id && open));
    return (
      <li key={e.id} className={`flex items-center gap-3 border-l-4 py-2 pl-1 ${groupOf(e) ? groupStyle(groupOf(e)!.color).border : "border-l-transparent"}`}>
        <span className="w-6 shrink-0 text-right text-sm tabular-nums text-slate-400">{i + 1}</span>
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 items-baseline font-medium">
            {e.memberId ? <PlayerFlyInTrigger id={e.memberId} name={e.name} /> : <span className="truncate">{e.name}</span>}
            {e.shirtNumber !== null && <span className="ml-1 text-sm text-slate-500">#{e.shirtNumber}</span>}
            {me && e.memberId === me.id && <span className="ml-1 text-sm text-slate-500">({t("admin.you")})</span>}
            {groupOf(e) && (
              <GroupChip
                label={groupOf(e)!.label}
                color={groupOf(e)!.color}
                className="ml-1.5 shrink-0 self-center"
                title={t("week.togetherWith", {
                  names: listed.filter((x) => x.group === e.group && x.id !== e.id).map((x) => x.name).join(", "),
                })}
              />
            )}
          </p>
          <p className="text-xs text-slate-500">
            {e.positions.length === 0
              ? "—"
              : e.positions.map((p, i) => (
                  <span key={p}>
                    {i > 0 && " / "}
                    <PositionBadge position={p} />
                  </span>
                ))}
            {e.isGuest && (
              <>
                <span className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-sky-800">{t("week.guest")}</span>
                {e.invitedByName && <span className="ml-1">{t("week.invitedBy", { name: e.invitedByName })}</span>}
                {isAdmin && e.guestLevel !== null && <span className="ml-1">· {t("week.levelShort", { level: e.guestLevel })}</span>}
              </>
            )}
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          {adminEdit && e.status === "WAITLIST" && (
            <ActionButton action={promoteEntry.bind(null, e.id)} className="btn-secondary px-2 py-1 text-xs">
              {t("week.promote")}
            </ActionButton>
          )}
          {canRemove && (
            <RemoveEntryButton
              entryId={e.id}
              name={e.name}
              needsReason={!(e.memberId === me?.id || (e.isGuest && e.invitedBy === me?.id))}
            />
          )}
        </div>
      </li>
    );
  };

  return (
    <PlayerFlyInProvider meId={me?.id ?? null}>
      <div className="space-y-4">
        <section className="card space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-sm text-slate-500">{season?.name} · {t("week.title")}</p>
              <h1 className="text-2xl font-bold capitalize">{when}</h1>
              <p className="text-slate-700">
                {time}
                {tournament.location && ` · ${tournament.location}`}
              </p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-sm font-medium ${open ? "bg-pitch-100 text-pitch-700" : "bg-slate-200 text-slate-700"}`}
            >
              {open ? t("week.open") : t(`tournamentStatus.${tournament.status}`)}
            </span>
          </div>
          <p className="text-sm text-slate-600">
            {t("week.deadline", { when: deadline })}
            {open && <span className="text-slate-500"> ({format.relativeTime(tournament.regDeadline)})</span>}
          </p>
          <p className="text-sm text-slate-600">
            {t("week.counts", { in: inList.length, max: tournament.maxPlayers, wait: waitList.length })}
          </p>

          {!me ? (
            <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
              {t("week.publicHint")}{" "}
              <Link href="/login" className="font-medium text-pitch-700 hover:underline">{t("login.title")} →</Link>
            </p>
          ) : (
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="font-medium">
              {mine?.status === "IN"
                ? t("week.statusIn")
                : mine?.status === "WAITLIST"
                  ? t("week.statusWait", { place: waitlistPlace(queue, mine.id) ?? 0 })
                  : t("week.statusNone")}
            </p>
            {myTeam && (
              <p className="mt-1 flex items-center gap-2 text-sm font-medium">
                <span className={`inline-block h-3.5 w-3.5 rounded-full border-2 ${COLOR_STYLE[myTeam.color].swatch}`} aria-hidden />
                {t("week.yourTeam", { team: t(`colors.${myTeam.color}`) })}
                <Link href={`/teams/${myTeam.id}`} className="font-normal text-pitch-700 hover:underline">{t("formation.open")} →</Link>
              </p>
            )}
            {mine?.removed && (
              <p className="mt-1 text-sm text-red-800">
                {t("week.youWereRemoved", { reason: mine.removed.reason })}
              </p>
            )}
            {mine && mine.status !== "OUT" && (open || adminEdit || mine.group !== null) && (
              <TogetherPicker
                myEntryId={mine.id}
                group={groupOf(mine)}
                members={listed
                  .filter((x) => mine.group !== null && x.group === mine.group && x.id !== mine.id)
                  .map((x) => ({ id: x.id, name: x.name, removable: x.isGuest && x.invitedBy === me.id }))}
                candidates={listed
                  .filter((x) => x.id !== mine.id && (mine.group === null || x.group !== mine.group))
                  .map((x) => ({ id: x.id, name: x.name, group: groupOf(x) }))}
                canEdit={open || adminEdit}
                max={GROUP_MAX}
              />
            )}
            {open ? (
              <div className="mt-2">
                {mine && mine.status !== "OUT" ? (
                  <ActionButton action={withdraw.bind(null, tournament.id)} confirm={t("week.withdrawConfirm")}>
                    {t("week.withdraw")}
                  </ActionButton>
                ) : (
                  <ActionButton action={register.bind(null, tournament.id)} className="btn">
                    {inList.length < tournament.maxPlayers ? t("week.register") : t("week.joinWaitlist")}
                  </ActionButton>
                )}
              </div>
            ) : (
              <p className="mt-1 text-sm text-slate-500">{t("week.closedHint")}</p>
            )}
          </div>
          )}
        </section>

        {published && teams.length > 0 && (
          <section className="space-y-3" aria-labelledby="teams-title">
            <div>
              <h2 id="teams-title" className="text-lg font-semibold">{t("week.teamsTitle")}</h2>
              {lineTeams.length > 0 && <p className="text-sm text-slate-500">{t("teams.linesHint")}</p>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {teams.map((team) => {
                const style = COLOR_STYLE[team.color];
                const mineHere = team === myTeam;
                return (
                  <section
                    key={team.id}
                    className={`overflow-hidden rounded-xl border bg-white shadow-sm ${mineHere ? "border-pitch-600 ring-2 ring-pitch-600" : "border-slate-200"}`}
                  >
                    <div className={`flex items-center justify-between gap-2 px-3 py-2 ${style.strip} ${style.text}`}>
                      <h3 className="font-semibold">{t("teams.teamName", { color: t(`colors.${team.color}`) })}</h3>
                      <span className="text-xs opacity-90">
                        {t("teams.playersN", { count: team.players.length })} · Ø{" "}
                        {(team.players.reduce((a, p) => a + p.score, 0) / Math.max(team.players.length, 1)).toFixed(1)}
                      </span>
                    </div>
                    <div className="px-3 pt-2">
                      <TeamMetrics
                        power={{ value: per8(team), avg: avgPower }}
                        // Shown to everyone (decided): rounded, and only for teams of 4+ (null otherwise).
                        morale={team.morale === null ? null : Math.round(team.morale * 10) / 10}
                        defense={team.defense !== null ? { value: team.defense, avg: avgDef } : null}
                        offense={team.offense !== null ? { value: team.offense, avg: avgOff } : null}
                        labels={metricLabels}
                      />
                    </div>
                    <ul className="divide-y divide-slate-100 px-3 py-1">
                      {team.players.map((p) => (
                        <li key={p.registrationId} className={`flex items-center gap-2 py-1.5 ${p.absent ? "opacity-50" : ""}`}>
                          <span className="min-w-0 flex-1 truncate">
                            {p.memberId ? <PlayerFlyInTrigger id={p.memberId} name={p.name} /> : p.name}
                            {p.shirtNumber !== null && <span className="ml-1 text-xs text-slate-400">#{p.shirtNumber}</span>}
                            {p.isLead && <span className="ml-1 rounded bg-pitch-100 px-1 text-[10px] font-semibold text-pitch-700">LEAD</span>}
                          {p.absent && <span className="ml-1 rounded bg-red-100 px-1 text-[10px] text-red-800">{t("attendance.noShowShort")}</span>}
                            {p.isGuest && <span className="ml-1 rounded bg-sky-100 px-1 text-[10px] text-sky-800">{t("week.guest")}</span>}
                          </span>
                          <PositionBadge position={p.position} className="text-xs text-slate-600" />
                        </li>
                      ))}
                      {team.extras.map((e) => (
                        <li key={`x${e.memberId}`} className="flex items-center gap-2 py-1.5">
                          <span className="min-w-0 flex-1 truncate">
                            <span className="mr-1 font-bold text-pitch-700" aria-hidden>+</span>
                            <PlayerFlyInTrigger id={e.memberId} name={e.name} />
                            <span className="ml-1 rounded bg-pitch-100 px-1 text-[10px] text-pitch-800">{t("attendance.extraShort")}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                    <Link href={`/teams/${team.id}`} className="block border-t border-slate-100 px-3 py-2 text-sm font-medium text-pitch-700 hover:bg-pitch-50">
                      ⚽ {t("formation.open")} →
                    </Link>
                  </section>
                );
              })}
            </div>
          </section>
        )}
        {published && matchList.length > 0 && (
          <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
            <section className="card space-y-2" aria-labelledby="fixtures-title">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="fixtures-title" className="text-lg font-semibold">{t("results.matchesTitle")}</h2>
                <span className="text-sm text-slate-500">{t("results.lengthShort", { minutes: schedule.minutes })}</span>
              </div>
              <MatchList matches={matchList} myTeamId={myTeam?.id} pitches={schedule.settings.pitches} />
            </section>
            <section className="card space-y-2 self-start" aria-labelledby="table-title">
              <h2 id="table-title" className="text-lg font-semibold">{t("results.tableTitle")}</h2>
              <StandingsTable rows={table} colors={new Map(teams.map((x) => [x.id, x.color]))} myTeamId={myTeam?.id} />
              {isAdmin && <Link href="/admin/results" className="btn-secondary">{t("results.enter")}</Link>}
            </section>
          </div>
        )}
        {tournament.status === "DRAFT" && (
          <p className="rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-600">{t("week.teamsDraft")}</p>
        )}

        <section className="card space-y-3">
          <h2 className="text-lg font-semibold">{t("week.participants", { count: inList.length, max: tournament.maxPlayers })}</h2>
          <p className="flex flex-wrap gap-2 text-xs" aria-label={t("week.positionsIn")}>
            {byPosition.map(([p, n]) => (
              <PositionBadge
                key={p}
                position={p}
                className={`rounded-full px-2 py-0.5 decoration-transparent ${p === "GK" && n < 4 ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
              >
                {POSITION_LABEL[p]} {n}
              </PositionBadge>
            ))}
          </p>
          {groups.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-500">{t("week.groupsTitle")}</p>
              <ul className="flex flex-wrap gap-1.5 text-sm">
                {groups.map((g) => (
                  <li key={g.id} className={`inline-flex items-center gap-1.5 rounded-lg border-l-4 bg-slate-50 py-0.5 pr-2 pl-1.5 ${groupStyle(g.color).border}`}>
                    <GroupChip label={g.label} color={g.color} />
                    <span>{g.members.map((m) => m.name).join(", ")}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {inList.length === 0 ? (
            <p className="text-sm text-slate-500">{t("week.empty")}</p>
          ) : (
            <ol className="divide-y divide-slate-100">{inList.map(row)}</ol>
          )}
        </section>

        {waitList.length > 0 && (
          <section className="card space-y-2">
            <h2 className="text-lg font-semibold">{t("week.waitlist", { count: waitList.length })}</h2>
            <ol className="divide-y divide-slate-100">{waitList.map(row)}</ol>
          </section>
        )}

        {removedList.length > 0 && (
          <section className="card space-y-2">
            <h2 className="text-lg font-semibold">{t("week.removedTitle", { count: removedList.length })}</h2>
            <ul className="divide-y divide-slate-100">
              {removedList.map((e) => (
                <li key={e.id} className="py-2">
                  <p className="font-medium">
                    {e.memberId ? <PlayerFlyInTrigger id={e.memberId} name={e.name} /> : e.name}
                    {e.isGuest && <span className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-xs text-sky-800">{t("week.guest")}</span>}
                  </p>
                  {me && <p className="text-sm text-slate-700">{t("week.removedReason", { reason: e.removed!.reason })}</p>}
                  <p className="text-xs text-slate-500">
                    {t("week.removedBy", {
                      name: e.removed!.byName ?? "Admin",
                      when: format.dateTime(new Date(e.removed!.at), { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }),
                    })}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {me && (open || adminEdit) && (
          <section className="card space-y-3">
            <div>
              <h2 className="text-lg font-semibold">{t("week.addGuestTitle")}</h2>
              <p className="text-sm text-slate-500">{t("week.addGuestIntro")}</p>
            </div>
            <GuestForm tournamentId={tournament.id} />
          </section>
        )}

        {isAdmin && (tournament.status === "DRAFT" || tournament.status === "PUBLISHED") && (
          <section className="card">
            <Link href="/admin/teams" className="btn-secondary">{t("week.makeTeams")}</Link>
          </section>
        )}

        {adminEdit && (
          <section className="card space-y-3">
            <div>
              <h2 className="text-lg font-semibold">{t("week.adminTitle")}</h2>
              <p className="text-sm text-slate-500">{t("week.adminHint")}</p>
            </div>
            <AdminAddMember tournamentId={tournament.id} candidates={candidates} />
            <AdminTogether
              players={listed.map((x) => ({ id: x.id, name: x.name, group: groupOf(x) }))}
              groups={groups.map((g) => ({ ...g, members: g.members.map((m) => ({ id: m.id, name: m.name })) }))}
            />
            <div className="flex flex-wrap gap-2">
              <Link href="/admin/teams" className="btn">{t("week.makeTeams")}</Link>
              <Link href="/admin/season" className="btn-secondary">{t("week.editTournament")}</Link>
            </div>
          </section>
        )}
      </div>
    </PlayerFlyInProvider>
  );
}
