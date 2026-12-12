import { Bot, EyeOff, Lock, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { OUTCOME_STATUS_LABELS, THREAD_STATUS_LABELS, type OutcomeStatus, type ThreadStatus } from "@/lib/life/constants";

export function VisibilityBadge({ visibility }: { visibility: string }) {
  if (visibility === "standard") return null;
  const Icon = visibility === "private" ? Lock : EyeOff;
  return (
    <Badge variant="outline" className="gap-1 text-xs font-normal" title={visibility === "private" ? "Never shared with agents" : "Shared only with tokens that have the sensitive scope"}>
      <Icon className="h-3 w-3" aria-hidden />
      {visibility === "private" ? "Private" : "Sensitive"}
    </Badge>
  );
}

/** Where a record came from. Agent-made records always say so. */
export function SourceBadge({ source }: { source: { type: string; label: string | null } }) {
  if (source.type !== "agent") return null;
  return (
    <Badge variant="secondary" className="gap-1 text-xs font-normal" title="Added by an agent">
      <Bot className="h-3 w-3" aria-hidden />
      {source.label ?? "Agent"}
    </Badge>
  );
}

export function AuthorBadge({ authorType, label }: { authorType: string; label?: string | null }) {
  const agent = authorType === "agent";
  const Icon = agent ? Bot : User;
  return (
    <Badge variant={agent ? "secondary" : "outline"} className="gap-1 text-xs font-normal">
      <Icon className="h-3 w-3" aria-hidden />
      {agent ? `Interpretation${label ? ` · ${label}` : ""}` : "Your words"}
    </Badge>
  );
}

const OUTCOME_TONE: Record<string, string> = {
  planned: "border-dashed text-muted-foreground",
  reported: "border-amber-500/50 text-amber-700 dark:text-amber-300",
  confirmed: "border-primary/40 text-primary",
  verified: "border-primary bg-primary/10 text-primary",
  dismissed: "text-muted-foreground line-through",
};

export function OutcomeStatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={cn("text-xs font-normal", OUTCOME_TONE[status])}>
      {OUTCOME_STATUS_LABELS[status as OutcomeStatus] ?? status}
    </Badge>
  );
}

export function ThreadStatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className="text-xs font-normal">
      {THREAD_STATUS_LABELS[status as ThreadStatus] ?? status}
    </Badge>
  );
}
