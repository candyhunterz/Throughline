import type { Metadata } from "next";
import { getLifeSession } from "@/components/life/session";
import { listOutcomes } from "@/lib/life/outcomes";
import { listThreads } from "@/lib/life/threads";
import { listDomains } from "@/lib/life/domains";
import { OutcomeLedger } from "@/components/life/outcomes/outcome-ledger";
import { outcomeServiceFilters, readOpenParam, readOutcomeFilterValues, type RawParams } from "@/components/life/outcomes/filters";
import { toJson, type OutcomeItem } from "@/components/life/outcomes/types";

export const metadata: Metadata = { title: "Outcomes · Throughline" };

export default async function OutcomesPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const { actor, timeZone } = await getLifeSession();
  const params = await searchParams;
  const values = readOutcomeFilterValues(params);
  const [page, threads, domains] = await Promise.all([
    listOutcomes(actor, outcomeServiceFilters(values, timeZone), { limit: 30 }),
    listThreads(actor, { includeArchived: true }, { limit: 100 }),
    listDomains(actor),
  ]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <OutcomeLedger
        key={JSON.stringify(values)}
        initialItems={toJson(page.items) as OutcomeItem[]}
        initialCursor={page.nextCursor}
        filters={values}
        openId={readOpenParam(params)}
        threads={threads.items.map((thread) => ({ id: thread.id, title: thread.title }))}
        domains={domains.map((domain) => ({ id: domain.id, name: domain.name, color: domain.color, icon: domain.icon }))}
        timeZone={timeZone}
      />
    </div>
  );
}
