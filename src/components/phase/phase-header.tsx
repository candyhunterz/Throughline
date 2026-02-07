"use client";

import { useTransition } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Flag } from "lucide-react";
import { updatePhaseStatus } from "@/actions/phase";
import { STATUS_COLORS, STATUS_LABELS, PHASE_STATUSES } from "@/lib/constants";
import { toast } from "sonner";
import type { PhaseWithDetails } from "@/types";

interface PhaseHeaderProps {
  phase: PhaseWithDetails;
  curriculumId: number;
  curriculumName: string;
  curriculumColor: string;
}

export function PhaseHeader({ phase, curriculumId, curriculumName, curriculumColor }: PhaseHeaderProps) {
  const [isPending, startTransition] = useTransition();

  function handleStatusChange(status: string) {
    startTransition(async () => {
      await updatePhaseStatus(phase.id, curriculumId, status);
      toast.success(`Status updated to ${STATUS_LABELS[status]}`);
    });
  }

  return (
    <div className="mb-8">
      <Link
        href={`/curriculum/${curriculumId}`}
        className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 mb-4"
      >
        <ArrowLeft className="h-3 w-3" />
        Back to {curriculumName}
      </Link>

      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span
              className="inline-block w-3 h-3 rounded-full"
              style={{ backgroundColor: curriculumColor }}
            />
            <span className="font-mono text-xs text-muted-foreground">Phase {phase.phaseNumber}</span>
          </div>
          <h1 className="font-mono text-2xl font-bold tracking-tight">{phase.name}</h1>
          {phase.description && (
            <p className="text-sm text-muted-foreground mt-1">{phase.description}</p>
          )}
          <p className="text-xs text-muted-foreground mt-1 font-mono">
            Weeks {phase.weekStart}–{phase.weekEnd} · {phase.estimatedHours}h estimated
          </p>
        </div>

        <Select value={phase.status} onValueChange={handleStatusChange} disabled={isPending}>
          <SelectTrigger className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PHASE_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {phase.checkpoint && (
        <div className="mt-4 rounded-lg border border-primary/20 bg-primary/5 p-4 flex items-start gap-3">
          <Flag className="h-5 w-5 text-primary shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-mono text-primary mb-1">Checkpoint</p>
            <p className="text-sm">{phase.checkpoint}</p>
          </div>
        </div>
      )}
    </div>
  );
}
