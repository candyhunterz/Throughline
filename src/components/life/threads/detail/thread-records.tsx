"use client";

import { THREAD_SECTION_LIMIT } from "@/components/life/shared-labels";
import { useState } from "react";
import Link from "next/link";
import { CalendarDays, Sprout } from "lucide-react";
import { toast } from "sonner";
import { getEventAction, getOutcomeAction } from "@/actions/life-ui-b";
import { OutcomeStatusBadge } from "@/components/life/badges";
import { formatDateRange } from "@/components/life/format";
import { friendlyError } from "@/components/life/friendly-error";
import { CreateOutcomeDialog } from "@/components/life/outcomes/create-outcome-dialog";
import { OutcomeDetailSheet } from "@/components/life/outcomes/outcome-detail-sheet";
import { contributionLabel } from "@/components/life/outcomes/outcome-display";
import type { DomainOption, EventItem, OutcomeItem, ThreadOption } from "@/components/life/outcomes/types";
import { AddEventDialog } from "@/components/life/timeline/add-event-dialog";
import { EventDetailSheet, toEventItem } from "@/components/life/timeline/event-detail-sheet";
import { eventTypeLabel } from "@/components/life/timeline/event-type";

/** The thread page shows at most this many of each kind; the full list lives on its own page. */

export type ThreadOutcomeRow = {
  id: string;
  title: string;
  status: string;
  contribution: string;
  occurredAt: string;
  occurredEndAt: string | null;
  datePrecision: string;
};

export type ThreadEventRow = {
  id: string;
  title: string;
  eventType: string;
  timeframe: string;
  startDate: string;
  datePrecision: string;
};

const rowButton =
  "min-w-0 rounded-sm text-left [overflow-wrap:anywhere] underline-offset-2 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50";

type Shared = {
  threadId: string;
  threads: ThreadOption[];
  domains: DomainOption[];
  timeZone: string;
};

export function ThreadOutcomes({ outcomes, threadId, threads, domains, timeZone }: Shared & { outcomes: ThreadOutcomeRow[] }) {
  const [selected, setSelected] = useState<OutcomeItem | null>(null);
  const [open, setOpen] = useState(false);
  const listHref = `/outcomes?thread=${threadId}`;

  function openOutcome(id: string) {
    setSelected(null);
    setOpen(true);
    void getOutcomeAction(id).then((result) => {
      if (result.ok) setSelected(result.data as unknown as OutcomeItem);
      else {
        toast.error(friendlyError(result.error));
        setOpen(false);
      }
    });
  }

  return (
    <section aria-labelledby="outcomes-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="outcomes-heading" className="flex items-center gap-2 font-mono text-base font-semibold">
          <Sprout className="h-4 w-4 text-primary" aria-hidden />
          Outcomes
        </h2>
        <CreateOutcomeDialog
          threads={threads}
          domains={domains}
          timeZone={timeZone}
          defaultThreadIds={[threadId]}
          label="Add outcome"
          variant="outline"
          size="sm"
        />
      </div>
      {outcomes.length ? (
        <ul className="divide-y rounded-lg border">
          {outcomes.map((outcome) => (
            <li key={outcome.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
              <button type="button" className={rowButton} onClick={() => openOutcome(outcome.id)}>
                {outcome.title}
              </button>
              <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {formatDateRange(outcome.occurredAt, outcome.occurredEndAt, timeZone, outcome.datePrecision)}
                {outcome.contribution !== "human" ? <span>{contributionLabel(outcome.contribution)}</span> : null}
                <OutcomeStatusBadge status={outcome.status} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nothing noted as coming of this thread yet.</p>
      )}
      {outcomes.length ? (
        <p className="text-xs text-muted-foreground">
          {outcomes.length >= THREAD_SECTION_LIMIT ? `Showing the latest ${THREAD_SECTION_LIMIT}. ` : null}
          <Link href={listHref} className="text-primary underline-offset-2 hover:underline">
            All outcomes for this thread
          </Link>
        </p>
      ) : null}

      <OutcomeDetailSheet
        outcome={selected}
        open={open}
        onOpenChange={setOpen}
        onChange={(_, fresh) => setSelected(fresh)}
        threads={threads}
        domains={domains}
        timeZone={timeZone}
      />
    </section>
  );
}

export function ThreadEvents({ events, threadId, threads, domains, timeZone }: Shared & { events: ThreadEventRow[] }) {
  const [selected, setSelected] = useState<EventItem | null>(null);
  const [open, setOpen] = useState(false);
  const planned = events.filter((event) => event.timeframe === "planned");
  const happened = events.filter((event) => event.timeframe !== "planned");

  function openEvent(id: string) {
    setSelected(null);
    setOpen(true);
    void getEventAction(id).then((result) => {
      if (result.ok) setSelected(toEventItem(result.data));
      else {
        toast.error(friendlyError(result.error));
        setOpen(false);
      }
    });
  }

  return (
    <section aria-labelledby="events-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="events-heading" className="flex items-center gap-2 font-mono text-base font-semibold">
          <CalendarDays className="h-4 w-4 text-primary" aria-hidden />
          Life events
        </h2>
        <AddEventDialog
          threads={threads}
          domains={domains}
          timeZone={timeZone}
          defaultThreadIds={[threadId]}
          label="Add event"
          variant="outline"
          size="sm"
        />
      </div>
      {events.length ? (
        [
          { title: "Coming up", items: planned },
          { title: "Happened", items: happened },
        ]
          .filter((group) => group.items.length)
          .map((group) => (
            <div key={group.title} className="space-y-1.5">
              <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{group.title}</h3>
              <ul className="divide-y rounded-lg border">
                {group.items.map((event) => (
                  <li key={event.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                    <button type="button" className={rowButton} onClick={() => openEvent(event.id)}>
                      {event.title}
                    </button>
                    <span className="text-xs text-muted-foreground">
                      {eventTypeLabel(event.eventType)} · {formatDateRange(event.startDate, null, timeZone, event.datePrecision)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))
      ) : (
        <p className="text-sm text-muted-foreground">No life events linked to this thread yet.</p>
      )}
      {events.length >= THREAD_SECTION_LIMIT ? (
        <p className="text-xs text-muted-foreground">
          Showing the latest {THREAD_SECTION_LIMIT}.{" "}
          <Link href={`/timeline?thread=${threadId}&plans=1`} className="text-primary underline-offset-2 hover:underline">
            See them all on the timeline
          </Link>
        </p>
      ) : null}

      <EventDetailSheet
        event={selected}
        open={open}
        onOpenChange={setOpen}
        onChange={(_, fresh) => setSelected(fresh)}
        threads={threads}
        domains={domains}
        timeZone={timeZone}
      />
    </section>
  );
}
