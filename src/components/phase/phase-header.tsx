"use client";

import { useTransition } from "react";
import Link from "next/link";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EditableText } from "@/components/ui/editable-text";
import { ArrowLeft, Flag } from "lucide-react";
import { updatePhase, updatePhaseStatus } from "@/actions/phase";
import { STATUS_LABELS, PHASE_STATUSES } from "@/lib/constants";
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

  function handleFieldSave(field: string, value: string) {
    const formData = new FormData();
    formData.set(field, value);
    startTransition(async () => {
      try {
        await updatePhase(phase.id, curriculumId, formData);
      } catch {
        toast.error("Failed to update");
      }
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

      <div className="space-y-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span
              className="inline-block w-3 h-3 rounded-full"
              style={{ backgroundColor: curriculumColor }}
            />
            <span className="font-mono text-xs text-muted-foreground">Phase {phase.phaseNumber}</span>
          </div>
          <h1 className="font-mono text-2xl font-bold tracking-tight">
            <EditableText
              value={phase.name}
              onSave={(val) => handleFieldSave("name", val)}
              className="font-mono text-2xl font-bold tracking-tight"
              inputClassName="font-mono text-2xl font-bold tracking-tight"
            />
          </h1>
          <div className="mt-1">
            <EditableText
              value={phase.description || ""}
              onSave={(val) => handleFieldSave("description", val)}
              className="text-sm text-muted-foreground"
              inputClassName="text-sm"
              placeholder="Add description..."
              multiline
            />
          </div>
          <p className="text-xs text-muted-foreground mt-1 font-mono flex items-center gap-1">
            Weeks{" "}
            <EditableText
              value={String(phase.weekStart)}
              onSave={(val) => handleFieldSave("weekStart", val)}
              className="text-xs font-mono"
              inputClassName="text-xs font-mono w-12"
              type="number"
              min={1}
            />
            –
            <EditableText
              value={String(phase.weekEnd)}
              onSave={(val) => handleFieldSave("weekEnd", val)}
              className="text-xs font-mono"
              inputClassName="text-xs font-mono w-12"
              type="number"
              min={1}
            />
            ·{" "}
            <EditableText
              value={String(phase.estimatedHours)}
              onSave={(val) => handleFieldSave("estimatedHours", val)}
              className="text-xs font-mono"
              inputClassName="text-xs font-mono w-16"
              type="number"
              min={0}
              step={0.5}
            />
            h estimated
          </p>
        </div>

        <Select value={phase.status} onValueChange={handleStatusChange} disabled={isPending}>
          <SelectTrigger className="w-full sm:w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PHASE_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="mt-4 rounded-lg border border-primary/20 bg-primary/5 p-4 flex items-start gap-3">
        <Flag className="h-5 w-5 text-primary shrink-0 mt-0.5" />
        <div className="flex-1">
          <p className="text-xs font-mono text-primary mb-1">Checkpoint</p>
          <EditableText
            value={phase.checkpoint || ""}
            onSave={(val) => handleFieldSave("checkpoint", val)}
            className="text-sm"
            inputClassName="text-sm"
            placeholder="Set a checkpoint goal..."
          />
        </div>
      </div>
    </div>
  );
}
