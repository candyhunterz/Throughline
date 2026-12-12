/**
 * Time-zone aware period boundaries without extra dependencies.
 *
 * Weekly, monthly and annual summaries are computed in the user's configured IANA time
 * zone (User.timeZone), never the server's. All returned instants are UTC Dates.
 */

export type Period = "weekly" | "monthly" | "annual";

type WallClock = { year: number; month: number; day: number; hour: number; minute: number; second: number };

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string) {
  let cached = formatterCache.get(timeZone);
  if (!cached) {
    cached = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatterCache.set(timeZone, cached);
  }
  return cached;
}

export function wallClock(date: Date, timeZone: string): WallClock {
  const parts = Object.fromEntries(formatter(timeZone).formatToParts(date).map((part) => [part.type, part.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

/** Offset of `timeZone` from UTC at `date`, in milliseconds (e.g. -7h for UTC-07:00). */
export function zoneOffsetMs(date: Date, timeZone: string) {
  const wall = wallClock(date, timeZone);
  const asUtc = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** The UTC instant at which the given wall-clock time occurs in `timeZone`. */
export function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  timeZone: string,
  hour = 0,
  minute = 0,
): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  let result = guess - zoneOffsetMs(new Date(guess), timeZone);
  // Re-evaluate once in case the guess straddled a DST change.
  const corrected = guess - zoneOffsetMs(new Date(result), timeZone);
  if (corrected !== result) result = corrected;
  return new Date(result);
}

export function startOfZonedDay(date: Date, timeZone: string) {
  const wall = wallClock(date, timeZone);
  return zonedTimeToUtc(wall.year, wall.month, wall.day, timeZone);
}

/** Calendar arithmetic on a Y-M-D triple, independent of any time zone. */
function addCalendarDays(year: number, month: number, day: number, days: number) {
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

/** Returns [start, end) of the week (Monday start), month or year containing `anchor`. */
export function periodBounds(period: Period, anchor: Date, timeZone: string) {
  const wall = wallClock(anchor, timeZone);
  if (period === "weekly") {
    const weekday = new Date(Date.UTC(wall.year, wall.month - 1, wall.day)).getUTCDay();
    const back = weekday === 0 ? 6 : weekday - 1;
    const start = addCalendarDays(wall.year, wall.month, wall.day, -back);
    const end = addCalendarDays(start.year, start.month, start.day, 7);
    return {
      start: zonedTimeToUtc(start.year, start.month, start.day, timeZone),
      end: zonedTimeToUtc(end.year, end.month, end.day, timeZone),
    };
  }
  if (period === "monthly") {
    const nextMonth = wall.month === 12 ? { year: wall.year + 1, month: 1 } : { year: wall.year, month: wall.month + 1 };
    return {
      start: zonedTimeToUtc(wall.year, wall.month, 1, timeZone),
      end: zonedTimeToUtc(nextMonth.year, nextMonth.month, 1, timeZone),
    };
  }
  return {
    start: zonedTimeToUtc(wall.year, 1, 1, timeZone),
    end: zonedTimeToUtc(wall.year + 1, 1, 1, timeZone),
  };
}

/** Parses "2026-05-11" as that calendar day in `timeZone`; full ISO timestamps pass through. */
export function parseAnchor(value: string | null | undefined, timeZone: string): Date {
  if (!value) return new Date();
  const dayOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (dayOnly) {
    // Noon avoids landing on the previous day near midnight DST changes.
    return zonedTimeToUtc(Number(dayOnly[1]), Number(dayOnly[2]), Number(dayOnly[3]), timeZone, 12);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new RangeError("Invalid date");
  return parsed;
}

export function daysAgo(days: number, from = new Date()) {
  return new Date(from.getTime() - days * 86_400_000);
}

/** Formats an instant as a YYYY-MM-DD calendar day in `timeZone`. */
export function zonedDayKey(date: Date, timeZone: string) {
  const wall = wallClock(date, timeZone);
  return `${wall.year}-${String(wall.month).padStart(2, "0")}-${String(wall.day).padStart(2, "0")}`;
}

export function zonedYear(date: Date, timeZone: string) {
  return wallClock(date, timeZone).year;
}

/* --------------------------------------------------- dates sent by clients */

const ABSOLUTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})$/i;
const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?$/i;
const LOCAL_DAY = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

export type LifeDateKind = "instant" | "local_datetime" | "calendar";

function validCalendar(year: number, month: number, day: number) {
  const check = new Date(Date.UTC(year, month - 1, day));
  return check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day;
}

/**
 * Reads an ISO 8601 date sent by a client.
 *
 * - With `Z` or an offset (`2026-11-03T18:30:00-08:00`): that instant.
 * - Without an offset (`2026-11-03T18:30`): that wall-clock time in `timeZone`.
 * - A calendar value (`2026-11-03`, `2026-11` or `2026`): noon on that day (the 1st of
 *   the month, or 1 January) in `timeZone`. Noon keeps the record on the right local day
 *   across DST changes, like the web app's date inputs.
 *
 * With no `timeZone` (code that has not looked up the person's zone), offset-less values
 * fall back to JavaScript's own reading. Returns null for anything that is not ISO 8601.
 */
export function parseLifeDate(value: string, timeZone: string | null): { date: Date; kind: LifeDateKind } | null {
  const text = value.trim();
  if (ABSOLUTE.test(text)) {
    // "-0800" and "-08:00" are both ISO 8601; JavaScript only promises to read the second.
    const date = new Date(text.replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
    return Number.isNaN(date.getTime()) ? null : { date, kind: "instant" };
  }
  const local = LOCAL_DATE_TIME.exec(text);
  if (local) {
    const [year, month, day, hour, minute] = local.slice(1, 6).map(Number);
    const second = Number(local[6] ?? 0);
    const millis = Number((local[7] ?? "0").slice(0, 3).padEnd(3, "0"));
    if (!validCalendar(year, month, day) || hour > 23 || minute > 59 || second > 59) return null;
    if (!timeZone) {
      const date = new Date(text);
      return Number.isNaN(date.getTime()) ? null : { date, kind: "local_datetime" };
    }
    const base = zonedTimeToUtc(year, month, day, timeZone, hour, minute);
    return { date: new Date(base.getTime() + second * 1000 + millis), kind: "local_datetime" };
  }
  const calendar = LOCAL_DAY.exec(text);
  if (calendar) {
    const year = Number(calendar[1]);
    const month = Number(calendar[2] ?? 1);
    const day = Number(calendar[3] ?? 1);
    if (!validCalendar(year, month, day)) return null;
    if (!timeZone) {
      const date = new Date(text);
      return Number.isNaN(date.getTime()) ? null : { date, kind: "calendar" };
    }
    return { date: zonedTimeToUtc(year, month, day, timeZone, 12), kind: "calendar" };
  }
  return null;
}

/**
 * Reads a date from a query parameter (`from`, `to`, `since`) in the person's time zone.
 *
 * - With `Z` or an offset: that instant.
 * - Without an offset (`2026-12-01T09:00`): that wall-clock time in `timeZone`.
 * - A calendar value (`2026-12-01`, `2026-12` or `2026`): for `edge: "start"`, local
 *   midnight at the start of that day, month or year; for `edge: "end"`, local midnight at
 *   the start of the next one. Ranges are `from` inclusive and `to` exclusive, so
 *   `from=2026-12-01&to=2026-12-31` covers all of 1–31 December on the person's calendar.
 *
 * Returns null for anything that is not ISO 8601.
 */
export function parseLifeQueryDate(value: string, timeZone: string, edge: "start" | "end"): Date | null {
  const text = value.trim();
  const calendar = LOCAL_DAY.exec(text);
  if (!calendar) return parseLifeDate(text, timeZone)?.date ?? null;
  const year = Number(calendar[1]);
  const month = calendar[2] === undefined ? null : Number(calendar[2]);
  const day = calendar[3] === undefined ? null : Number(calendar[3]);
  if (!validCalendar(year, month ?? 1, day ?? 1)) return null;
  if (edge === "start") return zonedTimeToUtc(year, month ?? 1, day ?? 1, timeZone);
  if (day !== null) {
    const next = new Date(Date.UTC(year, month! - 1, day + 1));
    return zonedTimeToUtc(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), timeZone);
  }
  if (month !== null) {
    return month === 12 ? zonedTimeToUtc(year + 1, 1, 1, timeZone) : zonedTimeToUtc(year, month + 1, 1, timeZone);
  }
  return zonedTimeToUtc(year + 1, 1, 1, timeZone);
}
