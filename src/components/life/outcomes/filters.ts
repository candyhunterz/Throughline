/**
 * Turns URL search params into service filters for the outcome ledger and the timeline.
 * Shared by the server pages and the "load more" server actions so both read the same.
 */
import {
  CONTRIBUTIONS,
  EVENT_TYPES,
  OUTCOME_CATEGORIES,
  OUTCOME_STATUSES,
} from "@/lib/life/constants";
import { zonedTimeToUtc } from "@/lib/life/time";

export type RawParams = Record<string, string | string[] | undefined>;

const ID = /^[a-z0-9]{20,40}$/i;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

function one(params: RawParams, key: string) {
  const value = params[key];
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === "string" && first.length <= 100 ? first : undefined;
}

function oneOf<T extends string>(value: string | undefined, allowed: readonly T[]) {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

function dayStart(value: string | undefined, timeZone: string, offsetDays = 0) {
  const match = value ? DAY.exec(value) : null;
  if (!match) return undefined;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + offsetDays));
  if (Number.isNaN(date.getTime())) return undefined;
  return zonedTimeToUtc(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(), timeZone);
}

/** The record to open in a detail sheet when the page loads (`?open=<id>`), if any. */
export function readOpenParam(params: RawParams): string | undefined {
  const value = one(params, "open");
  return value && ID.test(value) ? value : undefined;
}

/** Drops `?open=` from the address once its sheet has closed, without a new history entry. */
export function addressWithoutOpen(href: string): string | null {
  const url = new URL(href);
  if (!url.searchParams.has("open")) return null;
  url.searchParams.delete("open");
  return `${url.pathname}${url.search}`;
}

/** The ledger's filters as they appear in the URL (all strings, empty when unset). */
export type OutcomeFilterValues = {
  status: string;
  category: string;
  contribution: string;
  thread: string;
  domain: string;
  from: string;
  to: string;
};

export function readOutcomeFilterValues(params: RawParams): OutcomeFilterValues {
  return {
    status: oneOf(one(params, "status"), OUTCOME_STATUSES) ?? "",
    category: oneOf(one(params, "category"), OUTCOME_CATEGORIES) ?? "",
    contribution: oneOf(one(params, "contribution"), CONTRIBUTIONS) ?? "",
    thread: ID.test(one(params, "thread") ?? "") ? one(params, "thread")! : "",
    domain: ID.test(one(params, "domain") ?? "") ? one(params, "domain")! : "",
    from: DAY.test(one(params, "from") ?? "") ? one(params, "from")! : "",
    to: DAY.test(one(params, "to") ?? "") ? one(params, "to")! : "",
  };
}

export function outcomeServiceFilters(values: OutcomeFilterValues, timeZone: string) {
  return {
    status: values.status ? [values.status] : undefined,
    category: values.category || undefined,
    contribution: values.contribution || undefined,
    threadId: values.thread || undefined,
    domainId: values.domain || undefined,
    from: dayStart(values.from, timeZone),
    // "to" is inclusive in the UI: everything before the start of the following day.
    to: dayStart(values.to, timeZone, 1),
  };
}

export const TIMELINE_KIND_OPTIONS = [
  { value: "outcome", label: "Outcomes" },
  { value: "event", label: "Life events" },
  { value: "thread_started", label: "Threads begun" },
  { value: "thread_status", label: "Thread changes" },
  { value: "goal", label: "Goals reached" },
  { value: "reflection", label: "Important reflections" },
] as const;

export type TimelineFilterValues = {
  year: string;
  domain: string;
  thread: string;
  kind: string;
  eventType: string;
  plans: boolean;
};

export function readTimelineFilterValues(params: RawParams): TimelineFilterValues {
  const year = one(params, "year");
  const kind = one(params, "kind");
  return {
    year: year && /^\d{4}$/.test(year) ? year : "",
    domain: ID.test(one(params, "domain") ?? "") ? one(params, "domain")! : "",
    thread: ID.test(one(params, "thread") ?? "") ? one(params, "thread")! : "",
    kind: TIMELINE_KIND_OPTIONS.some((option) => option.value === kind) ? kind! : "",
    eventType: oneOf(one(params, "eventType"), EVENT_TYPES) ?? "",
    plans: one(params, "plans") === "1",
  };
}

export function timelineServiceFilters(values: TimelineFilterValues) {
  return {
    year: values.year ? Number(values.year) : undefined,
    domainId: values.domain || undefined,
    threadId: values.thread || undefined,
    kinds: values.kind ? [values.kind] : values.eventType ? ["event"] : undefined,
    eventType: values.eventType || undefined,
    includeFuture: values.plans,
  };
}

/** Builds a query string from filter values, dropping empty ones. */
export function toQueryString(values: Record<string, string | boolean | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (typeof value === "boolean") continue;
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}
