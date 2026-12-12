import Link from "next/link";
import { BookMarked, CalendarClock, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { SourceBadge, ThreadStatusBadge, VisibilityBadge } from "@/components/life/badges";
import { formatLifeDate, relativeDays } from "@/components/life/format";
import { THREAD_TYPE_LABELS, type ThreadType } from "@/lib/life/constants";
import type { ThreadView } from "@/lib/life/threads";
import { DomainChip, type DomainLike } from "./domain-chip";

export function ThreadCard({
  thread,
  domainsById,
  timeZone,
  showStatus = true,
}: {
  thread: ThreadView;
  domainsById: Map<string, DomainLike>;
  timeZone: string;
  showStatus?: boolean;
}) {
  const domains = thread.domainIds.map((id) => domainsById.get(id)).filter((domain): domain is DomainLike => !!domain);
  const lastNoted = relativeDays(thread.lastMeaningfulAt);
  return (
    <article className="group relative flex flex-col gap-2 rounded-lg border bg-card p-4 transition-colors focus-within:ring-[3px] focus-within:ring-ring/50 hover:border-primary/40">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 font-medium leading-snug [overflow-wrap:anywhere]">
          <Link href={`/threads/${thread.id}`} className="outline-none after:absolute after:inset-0 after:content-['']">
            {thread.title}
          </Link>
        </h3>
        <div className="flex shrink-0 items-center gap-1.5">
          {thread.priority ? (
            <>
              <Star className="h-3.5 w-3.5 fill-primary/30 text-primary" aria-hidden />
              <span className="sr-only">Priority</span>
            </>
          ) : null}
          {showStatus ? <ThreadStatusBadge status={thread.status} /> : null}
        </div>
      </div>

      {thread.currentFocus ? (
        <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
          <span className="text-foreground/80">Focus:</span> {thread.currentFocus}
        </p>
      ) : thread.description ? (
        <p className="line-clamp-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">{thread.description}</p>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        {thread.confirmation === "proposed" ? (
          <Badge variant="outline" className="border-amber-500/50 text-xs font-normal text-amber-700 dark:text-amber-300">
            Suggested, waiting for you
          </Badge>
        ) : null}
        <SourceBadge source={thread.source} />
        <VisibilityBadge visibility={thread.visibility} />
        {thread.type !== "open_ended" ? (
          <span>{THREAD_TYPE_LABELS[thread.type as ThreadType] ?? thread.type}</span>
        ) : null}
        {thread.curriculum ? (
          <span className="inline-flex items-center gap-1">
            <BookMarked className="h-3 w-3" aria-hidden />
            {thread.curriculum.name}
          </span>
        ) : null}
        {thread.targetDate ? (
          <span className="inline-flex items-center gap-1">
            <CalendarClock className="h-3 w-3" aria-hidden />
            {formatLifeDate(thread.targetDate, timeZone)}
          </span>
        ) : null}
        {lastNoted ? <span>Last noted {lastNoted}</span> : null}
      </div>

      {domains.length ? (
        <div className="relative z-10 flex flex-wrap gap-1.5">
          {domains.map((domain) => (
            <DomainChip key={domain.id} domain={domain} href={`/threads?domain=${domain.id}`} />
          ))}
        </div>
      ) : null}
    </article>
  );
}
