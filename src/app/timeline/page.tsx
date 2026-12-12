import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getLifeSession } from "@/components/life/session";
import { getTimeline } from "@/lib/life/insights";
import { listThreads } from "@/lib/life/threads";
import { listDomains } from "@/lib/life/domains";
import { zonedYear } from "@/lib/life/time";
import { TimelineView } from "@/components/life/timeline/timeline-view";
import { readOpenParam, readTimelineFilterValues, timelineServiceFilters, type RawParams } from "@/components/life/outcomes/filters";
import { toJson } from "@/components/life/outcomes/types";

export const metadata: Metadata = { title: "Timeline · Throughline" };

export default async function TimelinePage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const { actor, userId, timeZone } = await getLifeSession();
  const params = await searchParams;
  const values = readTimelineFilterValues(params);
  const [timeline, threads, domains, outcomeSpan, eventSpan] = await Promise.all([
    getTimeline(actor, timelineServiceFilters(values), { limit: 30 }),
    listThreads(actor, { includeArchived: true }, { limit: 100 }),
    listDomains(actor),
    prisma.lifeOutcome.aggregate({ where: { userId }, _min: { occurredAt: true }, _max: { occurredAt: true } }),
    prisma.lifeEvent.aggregate({ where: { userId }, _min: { startDate: true }, _max: { startDate: true } }),
  ]);
  // Planned outcomes come back whatever includeFuture says, so plans are hidden here too.
  const items = values.plans ? timeline.items : timeline.items.filter((item) => !item.future);
  // The year filter spans the person's own records, from the earliest to the latest.
  const thisYear = zonedYear(new Date(), timeZone);
  const recordYears = [outcomeSpan._min.occurredAt, outcomeSpan._max.occurredAt, eventSpan._min.startDate, eventSpan._max.startDate]
    .filter((date): date is Date => date instanceof Date)
    .map((date) => zonedYear(date, timeZone));
  if (values.year) recordYears.push(Number(values.year));
  const latest = Math.max(thisYear, ...recordYears);
  const earliest = Math.min(thisYear, ...recordYears);
  const years = Array.from({ length: latest - earliest + 1 }, (_, index) => latest - index);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <TimelineView
        key={JSON.stringify(values)}
        initialItems={toJson(items)}
        initialCursor={timeline.nextCursor}
        filters={values}
        openEventId={readOpenParam(params)}
        years={years}
        threads={threads.items.map((thread) => ({ id: thread.id, title: thread.title }))}
        domains={domains.map((domain) => ({ id: domain.id, name: domain.name, color: domain.color, icon: domain.icon }))}
        timeZone={timeZone}
      />
    </div>
  );
}
