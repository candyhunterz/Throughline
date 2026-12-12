"use client";

import { Link2, Repeat } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { OutcomeStatusBadge, SourceBadge, VisibilityBadge } from "@/components/life/badges";
import { ExternalLink } from "@/components/life/safe-markdown";
import { formatDateRange } from "@/components/life/format";
import {
  categoryLabel,
  ContributionBadge,
  ImpactLine,
  OUTCOME_SURFACE,
  OutcomeStatusIcon,
  outcomeStatusHint,
} from "./outcome-display";
import type { DomainOption, OutcomeItem, ThreadOption } from "./types";

export function OutcomeCard({
  outcome,
  timeZone,
  threads,
  domains,
  onOpen,
}: {
  outcome: OutcomeItem;
  timeZone: string;
  threads: Map<string, ThreadOption>;
  domains: Map<string, DomainOption>;
  onOpen: (id: string) => void;
}) {
  const threadNames = outcome.threadIds.map((id) => threads.get(id)?.title).filter(Boolean) as string[];
  const domainItems = outcome.domainIds.map((id) => domains.get(id)).filter(Boolean) as DomainOption[];
  const links = outcome.evidence.filter((item) => item.url);
  const reports = outcome.corroborations + 1;

  return (
    <article
      className={cn("rounded-lg border bg-card p-4 transition-colors", OUTCOME_SURFACE[outcome.status])}
      aria-label={`${outcome.title}, ${outcomeStatusHint(outcome.status) || outcome.status}`}
    >
      <div className="flex items-start gap-3">
        <OutcomeStatusIcon status={outcome.status} className="mt-1" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => onOpen(outcome.id)}
              className={cn(
                "min-w-0 rounded-sm text-left font-medium leading-snug [overflow-wrap:anywhere] underline-offset-2 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50",
                outcome.status === "dismissed" && "line-through",
              )}
            >
              {outcome.title}
            </button>
            <OutcomeStatusBadge status={outcome.status} />
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <time dateTime={outcome.occurredAt}>
              {formatDateRange(outcome.occurredAt, outcome.occurredEndAt, timeZone, outcome.datePrecision)}
            </time>
            <span aria-hidden>·</span>
            <span>{categoryLabel(outcome.category)}</span>
            {threadNames.length ? (
              <>
                <span aria-hidden>·</span>
                <span className="min-w-0 [overflow-wrap:anywhere]">{threadNames.join(", ")}</span>
              </>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <ContributionBadge contribution={outcome.contribution} />
            <SourceBadge source={outcome.source} />
            <VisibilityBadge visibility={outcome.visibility} />
            {domainItems.map((domain) => (
              <Badge key={domain.id} variant="outline" className="gap-1 text-xs font-normal">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: domain.color }} aria-hidden />
                {domain.name}
              </Badge>
            ))}
            {outcome.corroborations > 0 ? (
              <Badge variant="outline" className="gap-1 text-xs font-normal" title="The same outcome was reported more than once">
                <Repeat className="h-3 w-3" aria-hidden />
                Reported {reports} times
              </Badge>
            ) : null}
          </div>

          {outcome.impact ? <ImpactLine impact={outcome.impact} /> : null}

          {links.length ? (
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="Evidence">
              {links.slice(0, 3).map((item) => (
                <li key={item.id} className="inline-flex min-w-0 max-w-full items-center gap-1">
                  <Link2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  <ExternalLink href={item.url!} className="min-w-0 [overflow-wrap:anywhere]">
                    {item.title || item.url}
                  </ExternalLink>
                </li>
              ))}
              {links.length > 3 ? <li className="text-xs text-muted-foreground">+{links.length - 3} more</li> : null}
            </ul>
          ) : null}
        </div>
      </div>
    </article>
  );
}
