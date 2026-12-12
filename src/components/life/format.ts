/** Formats a stored instant for display in the person's time zone, honouring date precision. */
export function formatLifeDate(
  value: Date | string | null | undefined,
  timeZone: string,
  precision: string = "day",
): string {
  if (!value) return "";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  const options: Intl.DateTimeFormatOptions =
    precision === "year"
      ? { year: "numeric", timeZone }
      : precision === "month"
        ? { year: "numeric", month: "long", timeZone }
        : { year: "numeric", month: "short", day: "numeric", timeZone };
  const formatted = new Intl.DateTimeFormat("en", options).format(date);
  return precision === "approximate" ? `around ${formatted}` : formatted;
}

export function formatDateRange(
  start: Date | string,
  end: Date | string | null | undefined,
  timeZone: string,
  precision = "day",
) {
  const from = formatLifeDate(start, timeZone, precision);
  if (!end) return from;
  const to = formatLifeDate(end, timeZone, precision);
  return from === to ? from : `${from} – ${to}`;
}

export function formatMinutes(minutes: number | null | undefined) {
  if (minutes === null || minutes === undefined) return "Unknown";
  if (minutes < 60) return `${minutes} min`;
  const hours = minutes / 60;
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} h`;
}

export function relativeDays(value: Date | string | null | undefined) {
  if (!value) return null;
  const date = typeof value === "string" ? new Date(value) : value;
  const days = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 45) return `${days} days ago`;
  const months = Math.round(days / 30);
  if (months < 18) return `${months} months ago`;
  return `${Math.round(days / 365)} years ago`;
}

/** Value for an <input type="date"> in the person's time zone. */
export function toDateInputValue(value: Date | string | null | undefined, timeZone: string) {
  if (!value) return "";
  const date = typeof value === "string" ? new Date(value) : value;
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  return parts;
}

/** Converts a YYYY-MM-DD input (a day in the person's time zone) to an ISO instant at local noon. */
export function fromDateInputValue(value: string, timeZone: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const guess = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
  const wall = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(guess));
  const get = (type: string) => Number(wall.find((part) => part.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"));
  return new Date(guess - (asUtc - guess)).toISOString();
}
