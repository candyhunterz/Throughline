"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarHeart, Flag, GitBranch, History, Leaf, Quote, Sprout } from "lucide-react";
import { toast } from "sonner";
import { friendlyError } from "@/components/life/friendly-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { EmptyState, PageHeader } from "@/components/life/page-header";
import { AuthorBadge, OutcomeStatusBadge, SourceBadge } from "@/components/life/badges";
import { formatDateRange } from "@/components/life/format";
import { getEventAction, getOutcomeAction, loadMoreTimelineAction } from "@/actions/life-ui-b";
import { THREAD_STATUS_LABELS, type ThreadStatus } from "@/lib/life/constants";
import { wallClock } from "@/lib/life/time";
import { OutcomeDetailSheet } from "@/components/life/outcomes/outcome-detail-sheet";
import { categoryLabel } from "@/components/life/outcomes/outcome-display";
import { addressWithoutOpen, type TimelineFilterValues } from "@/components/life/outcomes/filters";
import type { DomainOption, EventItem, OutcomeItem, ThreadOption, TimelineEntry } from "@/components/life/outcomes/types";
import { AddEventDialog } from "./add-event-dialog";
import { EventDetailSheet, toEventItem } from "./event-detail-sheet";
import { eventTypeLabel } from "./event-type";
import { TimelineFilters } from "./timeline-filters";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const KIND_ICON = {
  outcome: Leaf,
  event: CalendarHeart,
  thread_started: Sprout,
  thread_status: GitBranch,
  goal: Flag,
  reflection: Quote,
} as const;

type Group = { year: number; buckets: { key: string; label: string; items: TimelineEntry[] }[] };

function groupItems(items: TimelineEntry[], timeZone: string): Group[] {
  const groups: Group[] = [];
  for (const item of items) {
    const wall = wallClock(new Date(item.date), timeZone);
    let group = groups.find((candidate) => candidate.year === wall.year);
    if (!group) {
      group = { year: wall.year, buckets: [] };
      groups.push(group);
    }
    const yearOnly = item.datePrecision === "year";
    const key = yearOnly ? "year" : String(wall.month);
    let bucket = group.buckets.find((candidate) => candidate.key === key);
    if (!bucket) {
      bucket = { key, label: yearOnly ? `Sometime in ${wall.year}` : MONTHS[wall.month - 1], items: [] };
      group.buckets.push(bucket);
    }
    bucket.items.push(item);
  }
  return groups;
}

const itemKey = (item: { kind: string; id: string }) => `${item.kind}:${item.id}`;

export function TimelineView({
  initialItems,
  initialCursor,
  filters,
  openEventId,
  years,
  threads,
  domains,
  timeZone,
}: {
  initialItems: TimelineEntry[];
  initialCursor: string | null;
  filters: TimelineFilterValues;
  /** A life event to open in its detail sheet straight away (from `?open=<id>`). */
  openEventId?: string;
  years: number[];
  threads: ThreadOption[];
  domains: DomainOption[];
  timeZone: string;
}) {
  const [pages, setPages] = useState<TimelineEntry[]>([]);
  const [pageCursor, setPageCursor] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Record<string, Partial<TimelineEntry> | null>>({});
  const [isLoading, startLoading] = useTransition();
  const [outcome, setOutcome] = useState<OutcomeItem | null>(null);
  const [outcomeOpen, setOutcomeOpen] = useState(false);
  const router = useRouter();
  const [event, setEvent] = useState<EventItem | null>(null);
  const [eventOpen, setEventOpen] = useState(Boolean(openEventId));
  const fetchedOpenId = useRef(false);
  const threadById = useMemo(() => new Map(threads.map((thread) => [thread.id, thread])), [threads]);
  const cursor = pages.length ? pageCursor : initialCursor;
  const filtered = Boolean(filters.year || filters.domain || filters.thread || filters.kind || filters.eventType);

  const items = useMemo(() => {
    const seen = new Set<string>();
    const merged: TimelineEntry[] = [];
    for (const item of [...initialItems, ...pages]) {
      const key = itemKey(item);
      if (seen.has(key)) continue;
      seen.add(key);
      const override = overrides[key];
      if (override === null) continue;
      merged.push(override ? { ...item, ...override } : item);
    }
    return merged;
  }, [initialItems, pages, overrides]);
  const groups = useMemo(() => groupItems(items, timeZone), [items, timeZone]);

  function loadMore() {
    if (!cursor) return;
    const params = {
      ...(filters.year ? { year: filters.year } : {}),
      ...(filters.domain ? { domain: filters.domain } : {}),
      ...(filters.thread ? { thread: filters.thread } : {}),
      ...(filters.kind ? { kind: filters.kind } : {}),
      ...(filters.eventType ? { eventType: filters.eventType } : {}),
      ...(filters.plans ? { plans: "1" } : {}),
    };
    startLoading(async () => {
      const result = await loadMoreTimelineAction(params, cursor);
      if (!result.ok) return void toast.error(friendlyError(result.error));
      const page = result.data as unknown as { items: TimelineEntry[]; nextCursor: string | null };
      setPages((current) => [...current, ...page.items]);
      setPageCursor(page.nextCursor);
    });
  }

  function openOutcome(id: string) {
    setOutcome(null);
    setOutcomeOpen(true);
    void getOutcomeAction(id).then((result) => {
      if (result.ok) setOutcome(result.data as unknown as OutcomeItem);
      else {
        toast.error(friendlyError(result.error));
        setOutcomeOpen(false);
      }
    });
  }

  useEffect(() => {
    if (!openEventId || fetchedOpenId.current) return;
    fetchedOpenId.current = true;
    void getEventAction(openEventId).then((result) => {
      if (result.ok) setEvent(toEventItem(result.data));
      else {
        toast.error(friendlyError(result.error));
        setEventOpen(false);
      }
    });
  }, [openEventId]);

  function handleEventOpenChange(next: boolean) {
    setEventOpen(next);
    if (next) return;
    const address = addressWithoutOpen(window.location.href);
    if (address) router.replace(address, { scroll: false });
  }

  function openEvent(id: string) {
    setEvent(null);
    setEventOpen(true);
    void getEventAction(id).then((result) => {
      if (result.ok) setEvent(toEventItem(result.data));
      else {
        toast.error(friendlyError(result.error));
        setEventOpen(false);
      }
    });
  }

  return (
    <>
      <PageHeader
        title="Timeline"
        description="The long view: what happened, what began, what changed. Plans and hopes appear with a dashed outline when you include them."
        actions={<AddEventDialog threads={threads} domains={domains} timeZone={timeZone} />}
      />

      <TimelineFilters values={filters} years={years} threads={threads} domains={domains} />

      {items.length === 0 ? (
        filtered ? (
          <EmptyState title="Nothing here for these filters" description="Try another year or clear a filter." />
        ) : (
          <EmptyState
            icon={<History className="h-6 w-6" aria-hidden />}
            title="Your timeline is waiting for its first moment"
            description="Add a life event, even an old one with an approximate date. Outcomes, new threads and reached goals will appear here on their own."
          />
        )
      ) : (
        <div className="space-y-10">
          {groups.map((group) => (
            <section key={group.year} aria-labelledby={`year-${group.year}`}>
              <h2
                id={`year-${group.year}`}
                className="mb-4 font-mono text-xl font-semibold"
              >
                {group.year}
              </h2>
              <div className="space-y-6">
                {group.buckets.map((bucket) => (
                  <section key={bucket.key} aria-label={`${bucket.label} ${group.year}`}>
                    <h3 className="mb-2 text-sm font-medium text-muted-foreground">{bucket.label}</h3>
                    <ol className="relative space-y-3 border-l pl-5">
                      {bucket.items.map((item) => (
                        <li key={itemKey(item)} className="relative">
                          <span
                            className={cn(
                              "absolute -left-[1.6rem] top-4 h-2.5 w-2.5 rounded-full border-2 border-background",
                              item.future ? "bg-muted-foreground/40" : "bg-primary",
                            )}
                            aria-hidden
                          />
                          <TimelineCard
                            item={item}
                            timeZone={timeZone}
                            threadById={threadById}
                            onOpenOutcome={openOutcome}
                            onOpenEvent={openEvent}
                          />
                        </li>
                      ))}
                    </ol>
                  </section>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {cursor ? (
        <div className="mt-8 flex justify-center">
          <Button variant="outline" onClick={loadMore} disabled={isLoading}>
            {isLoading ? "Loading…" : "Load earlier moments"}
          </Button>
        </div>
      ) : null}

      <OutcomeDetailSheet
        outcome={outcome}
        open={outcomeOpen}
        onOpenChange={setOutcomeOpen}
        onChange={(id, fresh) => {
          setOutcome(fresh);
          setOverrides((current) => ({
            ...current,
            [`outcome:${id}`]: fresh
              ? {
                  title: fresh.title,
                  date: fresh.occurredAt,
                  endDate: fresh.occurredEndAt,
                  datePrecision: fresh.datePrecision,
                  status: fresh.status,
                  subtype: fresh.category,
                  future: fresh.status === "planned",
                }
              : null,
          }));
        }}
        threads={threads}
        domains={domains}
        timeZone={timeZone}
      />
      <EventDetailSheet
        event={event}
        open={eventOpen}
        onOpenChange={handleEventOpenChange}
        onChange={(id, fresh) => {
          setEvent(fresh);
          setOverrides((current) => ({
            ...current,
            [`event:${id}`]: fresh
              ? {
                  title: fresh.title,
                  date: fresh.startDate,
                  endDate: fresh.endDate,
                  datePrecision: fresh.datePrecision,
                  status: fresh.confirmation,
                  subtype: fresh.eventType,
                  future: fresh.timeframe === "planned",
                }
              : null,
          }));
        }}
        threads={threads}
        domains={domains}
        timeZone={timeZone}
      />
    </>
  );
}

function TimelineCard({
  item,
  timeZone,
  threadById,
  onOpenOutcome,
  onOpenEvent,
}: {
  item: TimelineEntry;
  timeZone: string;
  threadById: Map<string, ThreadOption>;
  onOpenOutcome: (id: string) => void;
  onOpenEvent: (id: string) => void;
}) {
  const Icon = KIND_ICON[item.kind];
  const threadId = item.threadIds[0];
  const threadTitle = threadId ? threadById.get(threadId)?.title : undefined;
  const titleClass =
    "rounded-sm text-left font-medium leading-snug underline-offset-2 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50";

  let title: React.ReactNode;
  let meta: string | null = null;
  if (item.kind === "outcome") {
    title = (
      <button type="button" className={titleClass} onClick={() => onOpenOutcome(item.id)}>
        {item.title}
      </button>
    );
    meta = categoryLabel(item.subtype ?? "");
  } else if (item.kind === "event") {
    title = (
      <button type="button" className={titleClass} onClick={() => onOpenEvent(item.id)}>
        {item.title}
      </button>
    );
    meta = eventTypeLabel(item.subtype);
  } else if (item.kind === "thread_started") {
    title = (
      <Link href={`/threads/${item.id}`} className={titleClass}>
        Began “{item.title}”
      </Link>
    );
    meta = "New thread";
  } else if (item.kind === "thread_status") {
    title = (
      <Link href={`/threads/${threadId}`} className={titleClass}>
        “{item.title}” is now {(THREAD_STATUS_LABELS[item.status as ThreadStatus] ?? item.status ?? "").toLowerCase()}
      </Link>
    );
    meta = "Thread change";
  } else if (item.kind === "goal") {
    title = threadId ? (
      <Link href={`/threads/${threadId}`} className={titleClass}>
        Reached: {item.title}
      </Link>
    ) : (
      <span className="font-medium">Reached: {item.title}</span>
    );
    meta = item.subtype === "milestone" ? "Milestone" : "Goal";
  } else {
    title = <p className="text-sm leading-relaxed">{item.title}</p>;
    meta = "Reflection";
  }

  return (
    <article
      className={cn(
        "rounded-lg border bg-card p-3 sm:p-4",
        item.future && "border-dashed bg-transparent text-muted-foreground",
      )}
    >
      <div className="flex items-start gap-3">
        <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", item.future ? "text-muted-foreground" : "text-primary")} aria-hidden />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="text-foreground [overflow-wrap:anywhere]">{title}</div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <time dateTime={item.date}>{formatDateRange(item.date, item.endDate, timeZone, item.datePrecision)}</time>
            {meta ? (
              <>
                <span aria-hidden>·</span>
                <span>{meta}</span>
              </>
            ) : null}
            {threadTitle && item.kind !== "thread_started" && item.kind !== "thread_status" ? (
              <>
                <span aria-hidden>·</span>
                <span className="min-w-0 break-words">{threadTitle}</span>
              </>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {item.future ? (
              <Badge variant="outline" className="border-dashed text-xs font-normal">
                Planned
              </Badge>
            ) : null}
            {item.kind === "outcome" && item.status && item.status !== "planned" ? <OutcomeStatusBadge status={item.status} /> : null}
            {item.kind === "event" && item.status === "proposed" ? (
              <Badge variant="outline" className="border-amber-500/50 text-xs font-normal text-amber-700 dark:text-amber-300">
                Suggested, waiting for you
              </Badge>
            ) : null}
            {item.kind === "reflection" ? <AuthorBadge authorType={item.status ?? "user"} label={item.source.label} /> : null}
            {item.kind !== "reflection" ? <SourceBadge source={item.source} /> : null}
          </div>
        </div>
      </div>
    </article>
  );
}
