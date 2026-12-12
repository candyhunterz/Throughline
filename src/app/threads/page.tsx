import type { Metadata } from "next";
import Link from "next/link";
import { Settings2, Spool } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getLifeSession } from "@/components/life/session";
import { EmptyState, PageHeader } from "@/components/life/page-header";
import { Button } from "@/components/ui/button";
import { listThreads } from "@/lib/life/threads";
import { listDomains } from "@/lib/life/domains";
import {
  THREAD_STATUSES,
  THREAD_STATUS_LABELS,
  THREAD_TYPES,
  THREAD_TYPE_LABELS,
  type ThreadStatus,
  type ThreadType,
} from "@/lib/life/constants";
import { CreateThreadDialog } from "@/components/life/threads/create-thread-dialog";
import { ThreadCard } from "@/components/life/threads/thread-card";
import { DomainChip, type DomainLike } from "@/components/life/threads/domain-chip";
import { SeedDomainsButton } from "@/components/life/threads/seed-domains-button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Threads · Throughline" };

type SearchParams = { status?: string | string[]; domain?: string | string[]; type?: string | string[] };

const GROUPS: { key: string; title: string; note?: string; statuses: ThreadStatus[] }[] = [
  { key: "current", title: "In your life now", statuses: ["active", "ongoing", "exploring"] },
  { key: "resting", title: "Resting", note: "Set down for now. They can stay here as long as you like.", statuses: ["paused"] },
  { key: "completed", title: "Completed", statuses: ["completed"] },
  { key: "archived", title: "Archived", statuses: ["archived"] },
];

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ThreadsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const { actor, userId, timeZone } = await getLifeSession();

  const status = THREAD_STATUSES.includes(first(params.status) as ThreadStatus) ? (first(params.status) as ThreadStatus) : undefined;
  const type = THREAD_TYPES.includes(first(params.type) as ThreadType) ? (first(params.type) as ThreadType) : undefined;
  const domainParam = first(params.domain);

  const [allDomains, curriculums] = await Promise.all([
    listDomains(actor, { includeArchived: true }),
    prisma.curriculum.findMany({ where: { userId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const domain = allDomains.find((item) => item.id === domainParam);
  const { items } = await listThreads(
    actor,
    { status: status ? [status] : undefined, domainId: domain?.id, type, includeArchived: status === "archived" },
    { limit: 100 },
  );
  // Threads the person dismissed stay out of sight.
  const threads = items.filter((thread) => thread.confirmation !== "dismissed");

  const activeDomains = allDomains.filter((item) => !item.archived);
  const domainsById = new Map<string, DomainLike>(allDomains.map((item) => [item.id, item]));
  const filtered = Boolean(status || type || domain);

  const href = (next: Partial<Record<"status" | "domain" | "type", string | undefined>>) => {
    const query = new URLSearchParams();
    const merged = { status, domain: domain?.id, type, ...next };
    for (const [key, value] of Object.entries(merged)) if (value) query.set(key, value);
    const text = query.toString();
    return text ? `/threads?${text}` : "/threads";
  };

  const groups = GROUPS.map((group) => ({
    ...group,
    threads: threads.filter((thread) => group.statuses.includes(thread.status as ThreadStatus)),
  })).filter((group) => group.threads.length > 0);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <PageHeader
        title="Threads"
        description="The projects, practices, interests and transitions running through your life. A thread can be just a title."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/threads/domains">
                <Settings2 className="mr-2 h-4 w-4" aria-hidden />
                Domains
              </Link>
            </Button>
            <CreateThreadDialog
              key={domain?.id ?? "any"}
              domains={activeDomains}
              curriculums={curriculums}
              timeZone={timeZone}
              defaultDomainId={domain && !domain.archived ? domain.id : undefined}
            />
          </>
        }
      />

      <nav aria-label="Filter threads" className="mb-8 space-y-3">
        <FilterRow label="Status">
          <FilterLink href={href({ status: undefined })} active={!status}>
            Any
          </FilterLink>
          {THREAD_STATUSES.map((value) => (
            <FilterLink key={value} href={href({ status: value })} active={status === value}>
              {THREAD_STATUS_LABELS[value]}
            </FilterLink>
          ))}
        </FilterRow>
        <FilterRow label="Kind">
          <FilterLink href={href({ type: undefined })} active={!type}>
            Any
          </FilterLink>
          {THREAD_TYPES.map((value) => (
            <FilterLink key={value} href={href({ type: value })} active={type === value}>
              {THREAD_TYPE_LABELS[value]}
            </FilterLink>
          ))}
        </FilterRow>
        {activeDomains.length || domain ? (
          <FilterRow label="Domain">
            <FilterLink href={href({ domain: undefined })} active={!domain}>
              Any
            </FilterLink>
            {(domain && domain.archived ? [...activeDomains, domain] : activeDomains).map((item) => (
              <DomainChip key={item.id} domain={item} href={href({ domain: item.id })} active={domain?.id === item.id} className="py-1" />
            ))}
          </FilterRow>
        ) : null}
      </nav>

      {groups.length === 0 ? (
        filtered ? (
          <EmptyState
            icon={<Spool className="h-6 w-6" aria-hidden />}
            title="No threads match"
            description="Nothing here with these filters. That is fine; try another view."
            action={
              <Button variant="outline" asChild>
                <Link href="/threads">Show all threads</Link>
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<Spool className="h-6 w-6" aria-hidden />}
            title="No threads yet"
            description="Start with one thing that is part of your life right now. It can be as small as a title."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <CreateThreadDialog domains={activeDomains} curriculums={curriculums} timeZone={timeZone} label="Add your first thread" />
                {activeDomains.length === 0 ? <SeedDomainsButton /> : null}
              </div>
            }
          />
        )
      ) : (
        <div className="space-y-10">
          {groups.map((group) => (
            <section key={group.key} aria-labelledby={`group-${group.key}`}>
              <div className="mb-3">
                <h2 id={`group-${group.key}`} className="font-mono text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                  {group.title}
                </h2>
                {group.note ? <p className="mt-1 text-xs text-muted-foreground">{group.note}</p> : null}
              </div>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {group.threads.map((thread) => (
                  <ThreadCard key={thread.id} thread={thread} domainsById={domainsById} timeZone={timeZone} showStatus={group.key === "current"} />
                ))}
              </div>
            </section>
          ))}
          {!status ? (
            <p className="text-xs text-muted-foreground">
              Archived threads are tucked away.{" "}
              <Link href={href({ status: "archived" })} className="text-primary underline-offset-2 hover:underline">
                Show archived
              </Link>
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
      <span className="w-16 shrink-0 pt-1 text-xs font-medium text-muted-foreground">{label}</span>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function FilterLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={cn(
        "rounded-full border px-2.5 py-1 text-xs transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
        active ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </Link>
  );
}
