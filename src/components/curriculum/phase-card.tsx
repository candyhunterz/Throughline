"use client";

import { useTransition } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { EditableText } from "@/components/ui/editable-text";
import { formatMinutesToHours } from "@/lib/utils";
import { STATUS_COLORS, STATUS_LABELS } from "@/lib/constants";
import { reorderPhase, updatePhase } from "@/actions/phase";
import { ChevronUp, ChevronDown, ChevronRight, Flag, Lock, GripVertical, GitBranch } from "lucide-react";
import { toast } from "sonner";
import type { PhaseWithDetails } from "@/types";

interface PhaseCardProps {
  phase: PhaseWithDetails;
  curriculumId: number;
  curriculumColor: string;
  isFirst: boolean;
  isLast: boolean;
  isBlocked?: boolean;
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>;
}

export function PhaseCard({ phase, curriculumId, curriculumColor, isFirst, isLast, isBlocked, dragHandleProps }: PhaseCardProps) {
  const [isPending, startTransition] = useTransition();

  const completedTopics = phase.topics.filter((t) => t.completed).length;
  const totalTopics = phase.topics.length;
  const topicProgress = totalTopics > 0 ? (completedTopics / totalTopics) * 100 : 0;

  const totalMinutes = phase.timeLogs.reduce((sum, log) => sum + log.minutes, 0);

  function handleReorder(direction: "up" | "down") {
    startTransition(() => reorderPhase(phase.id, curriculumId, direction));
  }

  function handleFieldSave(field: string, value: string) {
    const formData = new FormData();
    formData.set(field, value);
    startTransition(async () => {
      try {
        await updatePhase(phase.id, curriculumId, formData);
      } catch {
        toast.error("Failed to update phase");
      }
    });
  }

  const phaseHref = `/curriculum/${curriculumId}/phase/${phase.id}`;

  return (
    <Link href={phaseHref} className="block">
      <Card className={`p-4 hover:bg-accent/50 active:bg-accent/70 transition-colors cursor-pointer group relative overflow-hidden ${isBlocked ? "opacity-60" : ""}`}>
        <div
          className="absolute top-0 left-0 w-1 h-full opacity-60"
          style={{ backgroundColor: curriculumColor }}
        />
        <div className="flex items-center gap-4 pl-3">
          {dragHandleProps && (
            <button
              className="cursor-grab opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity touch-none"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
              onPointerDown={(e) => e.stopPropagation()}
              {...dragHandleProps}
            >
              <GripVertical className="h-4 w-4 text-muted-foreground" />
            </button>
          )}

          <div className="hidden sm:flex flex-col gap-0.5" onClick={(e) => e.preventDefault()}>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              disabled={isFirst || isPending}
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleReorder("up"); }}
            >
              <ChevronUp className="h-3 w-3" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              disabled={isLast || isPending}
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleReorder("down"); }}
            >
              <ChevronDown className="h-3 w-3" />
            </Button>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="font-mono text-xs text-muted-foreground">Phase {phase.phaseNumber}</span>
              <EditableText
                value={phase.name}
                onSave={(val) => handleFieldSave("name", val)}
                className="font-semibold text-sm truncate max-w-[150px] sm:max-w-none"
                inputClassName="text-sm font-semibold"
              />
              <Badge variant="outline" className={`text-[10px] ${STATUS_COLORS[phase.status]}`}>
                {STATUS_LABELS[phase.status]}
              </Badge>
              {isBlocked && (
                <Lock className="h-3 w-3 text-destructive shrink-0" />
              )}
              {phase.dependencies && phase.dependencies.length > 0 && (
                <Badge variant="outline" className="text-[10px] gap-0.5">
                  <GitBranch className="h-2.5 w-2.5" />
                  {phase.dependencies.length}
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-2 sm:gap-4 text-xs text-muted-foreground flex-wrap">
              <span>{completedTopics}/{totalTopics} topics</span>
              <span>{formatMinutesToHours(totalMinutes)} / {phase.estimatedHours}h</span>
              <span className="font-mono hidden sm:inline">Weeks {phase.weekStart}–{phase.weekEnd}</span>
            </div>

            {totalTopics > 0 && (
              <Progress value={topicProgress} className="h-1 mt-2" />
            )}

            {phase.checkpoint && (
              <div className="flex items-center gap-1 mt-2 text-xs text-primary/80">
                <Flag className="h-3 w-3 shrink-0" />
                <EditableText
                  value={phase.checkpoint}
                  onSave={(val) => handleFieldSave("checkpoint", val)}
                  className="truncate text-xs text-primary/80"
                  inputClassName="text-xs"
                  placeholder="Set checkpoint..."
                />
              </div>
            )}
          </div>

          <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors shrink-0" />
        </div>
      </Card>
    </Link>
  );
}
