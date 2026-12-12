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
