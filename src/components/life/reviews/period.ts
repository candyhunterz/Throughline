/**
 * Period navigation shared by /reviews and /ai-usage: which week, month or year is
 * showing, and the dates of its neighbours, all in the person's time zone.
 */
import { REVIEW_PERIODS, type ReviewPeriod } from "@/lib/life/constants";
import { parseAnchor, periodBounds, zonedDayKey } from "@/lib/life/time";
import { formatLifeDate } from "@/components/life/format";

export const PERIOD_LABELS: Record<ReviewPeriod, string> = { weekly: "Week", monthly: "Month", annual: "Year" };
const NOUN: Record<ReviewPeriod, string> = { weekly: "week", monthly: "month", annual: "year" };

const HALF_DAY = 12 * 3_600_000;

export function resolvePeriod(
  params: Record<string, string | string[] | undefined>,
  timeZone: string,
  fallback: ReviewPeriod = "weekly",
) {
  const rawPeriod = Array.isArray(params.period) ? params.period[0] : params.period;
  const rawDate = Array.isArray(params.date) ? params.date[0] : params.date;
  const period = (REVIEW_PERIODS as readonly string[]).includes(rawPeriod ?? "") ? (rawPeriod as ReviewPeriod) : fallback;
  let anchor: Date;
  try {
    anchor = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? parseAnchor(rawDate, timeZone) : new Date();
  } catch {
    anchor = new Date();
  }
  if (Number.isNaN(anchor.getTime())) anchor = new Date();
  const { start, end } = periodBounds(period, anchor, timeZone);
  const now = new Date();
  const current = now >= start && now < end;
  const lastMoment = new Date(end.getTime() - 1);

  const label =
    period === "annual"
      ? formatLifeDate(start, timeZone, "year")
      : period === "monthly"
        ? formatLifeDate(start, timeZone, "month")
        : `${formatLifeDate(start, timeZone)} – ${formatLifeDate(lastMoment, timeZone)}`;

  return {
    period,
    anchor,
    start,
    end,
    label,
    current,
    currentLabel: `This ${NOUN[period]}`,
    noun: NOUN[period],
    anchorKey: zonedDayKey(anchor, timeZone),
    prevKey: zonedDayKey(new Date(start.getTime() - HALF_DAY), timeZone),
    nextKey: zonedDayKey(new Date(end.getTime() + HALF_DAY), timeZone),
    isFuture: start > now,
  };
}

export type ResolvedPeriod = ReturnType<typeof resolvePeriod>;
