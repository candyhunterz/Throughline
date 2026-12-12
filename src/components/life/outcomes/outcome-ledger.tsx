"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sprout } from "lucide-react";
import { toast } from "sonner";
import { friendlyError } from "@/components/life/friendly-error";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/life/page-header";
import { getOutcomeAction, loadMoreOutcomesAction } from "@/actions/life-ui-b";
import { CreateOutcomeDialog } from "./create-outcome-dialog";
import { OutcomeCard } from "./outcome-card";
import { OutcomeDetailSheet } from "./outcome-detail-sheet";
import { OutcomeFilters } from "./outcome-filters";
import { addressWithoutOpen, type OutcomeFilterValues } from "./filters";
import type { DomainOption, OutcomeItem, ThreadOption } from "./types";

export function OutcomeLedger({
  initialItems,
  initialCursor,
  filters,
  openId,
  threads,
  domains,
  timeZone,
}: {
  initialItems: OutcomeItem[];
  initialCursor: string | null;
  filters: OutcomeFilterValues;
  /** An outcome to open in the detail sheet straight away (from `?open=<id>`). */
  openId?: string;
  threads: ThreadOption[];
  domains: DomainOption[];
  timeZone: string;
}) {
  // Server props hold the first page and stay fresh after router.refresh(); local state
  // only adds the pages loaded since and the records changed in the detail sheet.
  const [pages, setPages] = useState<OutcomeItem[]>([]);
  const [pageCursor, setPageCursor] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Record<string, OutcomeItem | null>>({});
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(openId ?? null);
  const [fallback, setFallback] = useState<OutcomeItem | null>(null);
  const [sheetOpen, setSheetOpen] = useState(Boolean(openId));
  const fetchedOpenId = useRef(false);
  const [isLoading, startLoading] = useTransition();
  const threadMap = useMemo(() => new Map(threads.map((thread) => [thread.id, thread])), [threads]);
  const domainMap = useMemo(() => new Map(domains.map((domain) => [domain.id, domain])), [domains]);
  const filtered = Object.values(filters).some(Boolean);
  const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value)) as Record<string, string>;
  const cursor = pages.length ? pageCursor : initialCursor;

  const items = useMemo(() => {
    const seen = new Set<string>();
    const merged: OutcomeItem[] = [];
    for (const item of [...initialItems, ...pages]) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      const override = item.id in overrides ? overrides[item.id] : item;
      if (override) merged.push(override);
    }
    return merged;
  }, [initialItems, pages, overrides]);

  const selected =
    (selectedId && items.find((item) => item.id === selectedId)) ||
    (fallback && fallback.id === selectedId && overrides[fallback.id] !== null ? (overrides[fallback.id] ?? fallback) : null);

  function open(id: string) {
    setSelectedId(id);
    setSheetOpen(true);
    if (!items.some((item) => item.id === id)) {
      void getOutcomeAction(id).then((result) => {
        if (result.ok) setFallback(result.data as unknown as OutcomeItem);
        else {
          toast.error(friendlyError(result.error));
          setSheetOpen(false);
        }
      });
    }
  }

  // An outcome named in the address that is not on the first page is fetched on its own.
  useEffect(() => {
    if (!openId || fetchedOpenId.current) return;
    fetchedOpenId.current = true;
    if (initialItems.some((item) => item.id === openId)) return;
    void getOutcomeAction(openId).then((result) => {
      if (result.ok) setFallback(result.data as unknown as OutcomeItem);
      else {
        toast.error(friendlyError(result.error));
        setSheetOpen(false);
      }
    });
  }, [openId, initialItems]);

  function handleSheetOpenChange(next: boolean) {
    setSheetOpen(next);
    if (next) return;
    const address = addressWithoutOpen(window.location.href);
    if (address) router.replace(address, { scroll: false });
  }

  function loadMore() {
    if (!cursor) return;
    startLoading(async () => {
      const result = await loadMoreOutcomesAction(params, cursor);
      if (!result.ok) return void toast.error(friendlyError(result.error));
      const page = result.data as unknown as { items: OutcomeItem[]; nextCursor: string | null };
      setPages((current) => [...current, ...page.items]);
      setPageCursor(page.nextCursor);
    });
  }

  function handleChange(id: string, outcome: OutcomeItem | null) {
    setOverrides((current) => ({ ...current, [id]: outcome }));
  }

  return (
    <>
      <PageHeader
        title="Outcomes"
        description="What you made, reached, decided and experienced, in your own words. Agent reports wait here until you confirm them."
        actions={<CreateOutcomeDialog threads={threads} domains={domains} timeZone={timeZone} onOpenOutcome={open} />}
      />

      <OutcomeFilters values={filters} threads={threads} domains={domains} />

      <Legend />

      {items.length === 0 ? (
        filtered ? (
          <EmptyState
            title="Nothing matches these filters"
            description="Try widening the dates or clearing a filter. Everything you recorded is still here."
          />
        ) : (
          <EmptyState
            icon={<Sprout className="h-6 w-6" aria-hidden />}
            title="No outcomes noted yet"
            description="When something worth remembering happens, a finished project, a new skill, a decision you're glad you made, record it here. Agents can report outcomes too; they wait for you."
          />
        )
      ) : (
        <ol className="space-y-3" aria-label="Outcomes, newest first">
          {items.map((outcome) => (
            <li key={outcome.id}>
              <OutcomeCard outcome={outcome} timeZone={timeZone} threads={threadMap} domains={domainMap} onOpen={open} />
            </li>
          ))}
        </ol>
      )}

      {cursor ? (
        <div className="mt-6 flex justify-center">
          <Button variant="outline" onClick={loadMore} disabled={isLoading}>
            {isLoading ? "Loading…" : "Load more"}
          </Button>
        </div>
      ) : null}

      <OutcomeDetailSheet
        outcome={selected}
        open={sheetOpen}
        onOpenChange={handleSheetOpenChange}
        onChange={handleChange}
        threads={threads}
        domains={domains}
        timeZone={timeZone}
      />
    </>
  );
}

function Legend() {
  return (
    <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground" aria-label="What the outline of each outcome means">
      <li className="flex items-center gap-2">
        <span className="h-3 w-5 rounded-sm border border-dashed border-muted-foreground/60" aria-hidden />
        Planned
      </li>
      <li className="flex items-center gap-2">
        <span className="h-3 w-5 rounded-sm border border-l-4 border-l-amber-500/70 bg-amber-500/10" aria-hidden />
        Reported by an agent, waiting for you
      </li>
      <li className="flex items-center gap-2">
        <span className="h-3 w-5 rounded-sm border border-l-4 border-l-primary/50" aria-hidden />
        Confirmed by you
      </li>
      <li className="flex items-center gap-2">
        <span className="h-3 w-5 rounded-sm border border-l-4 border-l-primary bg-primary/10" aria-hidden />
        Verified with evidence
      </li>
    </ul>
  );
}
