/**
 * Wall-clock helpers. Admins type dates and times in the group's local time zone
 * (Europe/Berlin by default); the database stores UTC instants.
 */

export const DEFAULT_TZ = "Europe/Berlin";

type Parts = { year: number; month: number; day: number; hour: number; minute: number; second: number };

function partsIn(instant: Date, tz: string): Parts {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const p = Object.fromEntries(f.formatToParts(instant).map((x) => [x.type, x.value]));
  return { year: +p.year, month: +p.month, day: +p.day, hour: +p.hour, minute: +p.minute, second: +p.second };
}

/** Offset of tz from UTC at that instant, in ms. */
function offsetAt(instant: Date, tz: string) {
  const p = partsIn(instant, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{2}):(\d{2})$/;

/** "2026-12-06" + "18:30" in tz → UTC Date. Returns null for malformed input. */
export function zonedToUtc(date: string, time: string, tz = DEFAULT_TZ): Date | null {
  const d = DATE_RE.exec(date);
  const t = TIME_RE.exec(time);
  if (!d || !t) return null;
  const [y, mo, da, h, mi] = [+d[1], +d[2], +d[3], +t[1], +t[2]];
  if (mo < 1 || mo > 12 || da < 1 || da > 31 || h > 23 || mi > 59) return null;
  const guess = Date.UTC(y, mo - 1, da, h, mi);
  // Two passes handle the days when the offset changes (DST).
  let utc = guess - offsetAt(new Date(guess), tz);
  utc = guess - offsetAt(new Date(utc), tz);
  const check = partsIn(new Date(utc), tz);
  if (check.day !== da || check.month !== mo) return null; // e.g. 31 February
  return new Date(utc);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** UTC Date → { date: "YYYY-MM-DD", time: "HH:MM" } in tz (for form defaults). */
export function utcToZoned(instant: Date, tz = DEFAULT_TZ) {
  const p = partsIn(instant, tz);
  return { date: `${p.year}-${pad(p.month)}-${pad(p.day)}`, time: `${pad(p.hour)}:${pad(p.minute)}` };
}

/** Adds whole days to a YYYY-MM-DD date. */
export function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Start of the calendar week (Monday 00:00 in tz) that contains the instant, as UTC. */
export function weekStart(instant: Date, tz = DEFAULT_TZ): Date {
  const { date } = utcToZoned(instant, tz);
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  return zonedToUtc(addDays(date, -((weekday + 6) % 7)), "00:00", tz)!;
}
