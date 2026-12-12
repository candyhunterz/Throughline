import type { Metadata } from "next";
import { getLifeSession } from "@/components/life/session";
import { getTimeline } from "@/lib/life/insights";
import { listThreads } from "@/lib/life/threads";
import { listDomains } from "@/lib/life/domains";
import { zonedYear } from "@/lib/life/time";
import { TimelineView } from "@/components/life/timeline/timeline-view";
import { readTimelineFilterValues, timelineServiceFilters, type RawParams } from "@/components/life/outcomes/filters";
import { toJson } from "@/components/life/outcomes/types";

export const metadata: Metadata = { title: "Timeline · Throughline" };

export default async function TimelinePage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const { actor, timeZone } = await getLifeSession();
  const values = readTimelineFilterValues(await searchParams);
  const [timeline, threads, domains] = await Promise.all([
    getTimeline(actor, timelineServiceFilters(values), { limit: 30 }),
    listThreads(actor, { includeArchived: true }, { limit: 100 }),
    listDomains(actor),
  ]);
  // Planned outcomes come back whatever includeFuture says, so plans are hidden here too.
  const items = values.plans ? timeline.items : timeline.items.filter((item) => !item.future);
  const thisYear = zonedYear(new Date(), timeZone);
  const years = Array.from({ length: 86 }, (_, index) => thisYear + 5 - index);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <TimelineView
        key={JSON.stringify(values)}
        initialItems={toJson(items)}
        initialCursor={timeline.nextCursor}
        filters={values}
        years={years}
        threads={threads.items.map((thread) => ({ id: thread.id, title: thread.title }))}
        domains={domains.map((domain) => ({ id: domain.id, name: domain.name, color: domain.color, icon: domain.icon }))}
        timeZone={timeZone}
      />
    </div>
  );
}
