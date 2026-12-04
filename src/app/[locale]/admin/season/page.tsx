import { count, eq, and } from "drizzle-orm";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { getDb } from "@/db/client";
import { registrations } from "@/db/schema";
import { adminCanEdit } from "@/domain/registration";
import { addDays, utcToZoned } from "@/domain/time";
import { getCurrentMember } from "@/server/auth";
import { APP_TZ, getActiveSeason, getCurrentTournament, listSeasons, listTournaments } from "@/server/tournaments";
import { deleteTournament, endSeason } from "@/server/actions/tournaments";
import { ActionButton } from "@/components/ActionButton";
import { StartSeasonForm, TournamentForm, type TournamentDefaults } from "./SeasonForms";

/** "18:00" + 2 hours → "20:00" (capped at 23:59), default end time. */
function plusTwoHours(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h! + 2 > 23 ? "23:59" : `${String(h! + 2).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function playersIn(tournamentId: number) {
  return getDb()
    .select({ n: count() })
    .from(registrations)
    .where(and(eq(registrations.tournamentId, tournamentId), eq(registrations.status, "IN")))
    .get()!.n;
}

export default async function SeasonPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const me = await getCurrentMember();
  if (!me) return redirect({ href: "/login", locale });
  if (me.role !== "ADMIN") return redirect({ href: "/", locale });

  const t = await getTranslations();
  const format = await getFormatter();
  const today = utcToZoned(new Date(), APP_TZ).date;
  const season = getActiveSeason();
  const current = getCurrentTournament();
  const seasonTournaments = season ? listTournaments(season.id) : [];
  const past = listSeasons().filter((s) => s.status === "CLOSED");
  const day = (d: string) => format.dateTime(new Date(`${d}T12:00:00Z`), { day: "numeric", month: "numeric", year: "numeric" });

  let defaults: TournamentDefaults;
  if (current) {
    const s = utcToZoned(current.startsAt, APP_TZ);
    const d = utcToZoned(current.regDeadline, APP_TZ);
    defaults = {
      date: s.date,
      startTime: s.time,
      endTime: current.endsAt ? utcToZoned(current.endsAt, APP_TZ).time : plusTwoHours(s.time),
      deadlineDate: d.date,
      deadlineTime: d.time,
      location: current.location ?? "",
      maxPlayers: current.maxPlayers,
    };
  } else {
    // Next week, same weekday and times as the last tournament; otherwise a week from today.
    const last = seasonTournaments[0];
    if (last) {
      const s = utcToZoned(last.startsAt, APP_TZ);
      const d = utcToZoned(last.regDeadline, APP_TZ);
      let date = addDays(s.date, 7);
      while (date <= today) date = addDays(date, 7);
      const gap = Math.round((Date.parse(s.date) - Date.parse(d.date)) / 86400000);
      const endTime = last.endsAt ? utcToZoned(last.endsAt, APP_TZ).time : plusTwoHours(s.time);
      defaults = { date, startTime: s.time, endTime, deadlineDate: addDays(date, -gap), deadlineTime: d.time, location: last.location ?? "", maxPlayers: last.maxPlayers };
    } else {
      const date = addDays(today, 7);
      defaults = { date, startTime: "18:00", endTime: "20:00", deadlineDate: addDays(date, -1), deadlineTime: "20:00", location: "", maxPlayers: 48 };
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("season.title")}</h1>

      {!season ? (
        <section className="card space-y-3">
          <p className="text-slate-600">{t("season.none")}</p>
          <StartSeasonForm defaultName={t("season.defaultName", { year: today.slice(0, 4) })} today={today} />
        </section>
      ) : (
        <>
          <section className="card flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-lg font-semibold">{season.name}</p>
              <p className="text-sm text-slate-600">{t("season.active", { date: day(season.startDate) })}</p>
            </div>
            <ActionButton
              action={endSeason.bind(null, season.id, today)}
              confirm={t("season.endConfirm", { name: season.name })}
            >
              {t("season.end")}
            </ActionButton>
          </section>

          <section className="card space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold">{current ? t("season.editTournament") : t("season.newTournament")}</h2>
              {current && <Link href="/week" className="text-sm text-pitch-700 hover:underline">{t("season.openWeek")}</Link>}
            </div>
            {!current || adminCanEdit(current) ? (
              <TournamentForm key={current?.id ?? "new"} tournamentId={current?.id} defaults={defaults} tz={APP_TZ} />
            ) : (
              <p className="text-sm text-slate-600">{t(`tournamentStatus.${current.status}`)}</p>
            )}
            {current && adminCanEdit(current) && (
              <div className="border-t border-slate-200 pt-3">
                <ActionButton
                  action={deleteTournament.bind(null, current.id)}
                  confirm={t("season.deleteConfirm")}
                  className="btn-secondary text-red-700"
                >
                  {t("season.delete")}
                </ActionButton>
              </div>
            )}
          </section>

          <section className="card space-y-2">
            <h2 className="text-lg font-semibold">{t("season.tournaments")}</h2>
            {seasonTournaments.length === 0 ? (
              <p className="text-sm text-slate-500">{t("season.noTournaments")}</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {seasonTournaments.map((x) => (
                  <li key={x.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span>
                      {x.status === "CLOSED" ? (
                        <Link href={`/tournaments/${x.id}`} className="text-pitch-700 hover:underline">
                          {format.dateTime(x.startsAt, { weekday: "short", day: "numeric", month: "numeric", year: "numeric" })}
                        </Link>
                      ) : (
                        format.dateTime(x.startsAt, { weekday: "short", day: "numeric", month: "numeric", year: "numeric" })
                      )}{" "}
                      {format.dateTime(x.startsAt, { hour: "2-digit", minute: "2-digit" })}
                      {x.endsAt && `–${format.dateTime(x.endsAt, { hour: "2-digit", minute: "2-digit" })}`}
                      {x.location && <span className="text-slate-500"> · {x.location}</span>}
                    </span>
                    <span className="text-slate-600">
                      {t("season.players", { count: playersIn(x.id) })} · {t(`tournamentStatus.${x.status}`)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {past.length > 0 && (
        <section className="card space-y-2">
          <h2 className="text-lg font-semibold">{t("season.past")}</h2>
          <ul className="divide-y divide-slate-100 text-sm">
            {past.map((s) => (
              <li key={s.id} className="flex justify-between py-2">
                <span className="font-medium">{s.name}</span>
                <span className="text-slate-600">{t("season.range", { from: day(s.startDate), to: s.endDate ? day(s.endDate) : "…" })}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
