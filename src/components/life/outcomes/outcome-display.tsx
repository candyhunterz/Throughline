import { Bot, CalendarClock, CheckCircle2, CircleDashed, CircleHelp, Handshake, Hourglass, ShieldCheck, Sparkles, User, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { CONTRIBUTION_LABELS, IMPACT_KIND_LABELS, OUTCOME_CATEGORY_LABELS } from "@/lib/life/constants";
import type { OutcomeItem } from "./types";

/**
 * Display wording for the stored category, contribution and impact values. The constants
 * in src/lib/life/constants.ts are shared with the API; a few of their labels read like a
 * scorecard, so the UI words them more plainly here. Unknown values never show raw codes.
 */
const CATEGORY_DISPLAY: Record<string, string> = {
  ...OUTCOME_CATEGORY_LABELS,
  professional: "Work and career",
};

const CONTRIBUTION_DISPLAY: Record<string, string> = {
  ...CONTRIBUTION_LABELS,
  ai: "Largely AI's work",
  unknown: "Not recorded",
};

const IMPACT_KIND_DISPLAY: Record<string, string> = {
  ...IMPACT_KIND_LABELS,
  revenue_earned: "Money earned",
  opportunity_created: "Opportunities opened",
  project_delivered: "Projects finished",
  ip_produced: "Original work produced",
};

export const NOT_SAID = "Not said";

export function categoryLabel(category: string | null | undefined) {
  if (!category) return NOT_SAID;
  return CATEGORY_DISPLAY[category] ?? NOT_SAID;
}

export function contributionLabel(contribution: string | null | undefined) {
  if (!contribution) return NOT_SAID;
  return CONTRIBUTION_DISPLAY[contribution] ?? NOT_SAID;
}

export function impactKindLabel(kind: string | null | undefined) {
  if (!kind) return "Impact";
  return IMPACT_KIND_DISPLAY[kind] ?? "Other";
}

const CONTRIBUTION_ICONS: Record<string, typeof User> = {
  human: User,
  collaborative: Handshake,
  ai_assisted: Sparkles,
  ai: Bot,
};

export function ContributionBadge({ contribution }: { contribution: string }) {
  const Icon = CONTRIBUTION_ICONS[contribution] ?? CircleHelp;
  return (
    <Badge variant="outline" className="gap-1 text-xs font-normal" title="Who did the work">
      <Icon className="h-3 w-3" aria-hidden />
      {contributionLabel(contribution)}
    </Badge>
  );
}

/** Left accent and surface per status, so planned, reported, confirmed and verified read apart at a glance. */
export const OUTCOME_SURFACE: Record<string, string> = {
  planned: "border-dashed bg-transparent",
  reported: "border-l-4 border-l-amber-500/70 bg-amber-500/5",
  confirmed: "border-l-4 border-l-primary/50",
  verified: "border-l-4 border-l-primary bg-primary/5",
  dismissed: "opacity-60",
};

const STATUS_ICON: Record<string, typeof CheckCircle2> = {
  planned: CircleDashed,
  reported: Hourglass,
  confirmed: CheckCircle2,
  verified: ShieldCheck,
  dismissed: XCircle,
};

const STATUS_HINT: Record<string, string> = {
  planned: "Intended, not happened yet",
  reported: "An agent says this happened. It waits for you.",
  confirmed: "You said this happened",
  verified: "Confirmed by you and backed by evidence",
  dismissed: "You set this aside",
};

const STATUS_ICON_TONE: Record<string, string> = {
  planned: "text-muted-foreground",
  reported: "text-amber-600 dark:text-amber-400",
  confirmed: "text-primary",
  verified: "text-primary",
  dismissed: "text-muted-foreground",
};

export function OutcomeStatusIcon({ status, className }: { status: string; className?: string }) {
  const Icon = STATUS_ICON[status] ?? CheckCircle2;
  return <Icon className={cn("h-4 w-4 shrink-0", STATUS_ICON_TONE[status], className)} aria-hidden />;
}

export function outcomeStatusHint(status: string) {
  return STATUS_HINT[status] ?? "";
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(value);
}

/** Impact as a sentence fragment, with estimates and projections said out loud. */
export function ImpactLine({ impact }: { impact: OutcomeItem["impact"] }) {
  if (!impact) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-sm">
      <span className="text-muted-foreground">{impactKindLabel(impact.kind)}:</span>
      {impact.value !== null ? (
        <span className="font-medium">
          {formatNumber(impact.value)}
          {impact.unit ? ` ${impact.unit}` : ""}
        </span>
      ) : (
        <span className="text-muted-foreground">no figure</span>
      )}
      {impact.isProjected ? (
        <Badge variant="outline" className="gap-1 border-dashed text-xs font-normal" title="Expected, has not happened yet">
          <CalendarClock className="h-3 w-3" aria-hidden />
          Projected
        </Badge>
      ) : null}
      {impact.isEstimate ? (
        <Badge variant="outline" className="text-xs font-normal" title="An estimate, not a measured figure">
          ≈ Estimate
        </Badge>
      ) : null}
    </span>
  );
}
