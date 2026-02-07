"use client";

import { useTransition } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { formatMinutesToHours } from "@/lib/utils";
import { STATUS_COLORS, STATUS_LABELS } from "@/lib/constants";
import { reorderPhase } from "@/actions/phase";
import { ChevronUp, ChevronDown, ChevronRight, Flag } from "lucide-react";
import type { PhaseWithDetails } from "@/types";

interface PhaseCardProps {
  phase: PhaseWithDetails;
  curriculumId: number;
  curriculumColor: string;
  isFirst: boolean;
  isLast: boolean;
}

export function PhaseCard({ phase, curriculumId, curriculumColor, isFirst, isLast }: PhaseCardProps) {
  const [isPending, startTransition] = useTransition();

  const completedTopics = phase.topics.filter((t) => t.completed).length;
  const totalTopics = phase.topics.length;
  const topicProgress = totalTopics > 0 ? (completedTopics / totalTopics) * 100 : 0;

  const totalMinutes = phase.timeLogs.reduce((sum, log) => sum + log.minutes, 0);

  function handleReorder(direction: "up" | "down") {
    startTransition(() => reorderPhase(phase.id, curriculumId, direction));
  }

  return (
    <Link href={`/curriculum/${curriculumId}/phase/${phase.id}`}>
      <Card className="p-4 hover:bg-accent/50 transition-colors cursor-pointer group relative overflow-hidden">
        <div
          className="absolute top-0 left-0 w-1 h-full opacity-60"
          style={{ backgroundColor: curriculumColor }}
        />
        <div className="flex items-center gap-4 pl-3">
          <div className="flex flex-col gap-0.5" onClick={(e) => e.preventDefault()}>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              disabled={isFirst || isPending}
              onClick={(e) => { e.preventDefault(); handleReorder("up"); }}
            >
              <ChevronUp className="h-3 w-3" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              disabled={isLast || isPending}
              onClick={(e) => { e.preventDefault(); handleReorder("down"); }}
            >
              <ChevronDown className="h-3 w-3" />
            </Button>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="font-mono text-xs text-muted-foreground">Phase {phase.phaseNumber}</span>
              <span className="font-semibold text-sm truncate">{phase.name}</span>
              <Badge variant="outline" className={`text-[10px] ${STATUS_COLORS[phase.status]}`}>
                {STATUS_LABELS[phase.status]}
              </Badge>
            </div>

            <div className="flex items-center gap-4 text-xs text-muted-foreground">
              <span>{completedTopics}/{totalTopics} topics</span>
              <span>{formatMinutesToHours(totalMinutes)} / {phase.estimatedHours}h</span>
              <span className="font-mono">Weeks {phase.weekStart}–{phase.weekEnd}</span>
            </div>

            {totalTopics > 0 && (
              <Progress value={topicProgress} className="h-1 mt-2" />
            )}

            {phase.checkpoint && (
              <div className="flex items-center gap-1 mt-2 text-xs text-primary/80">
                <Flag className="h-3 w-3" />
                <span className="truncate">{phase.checkpoint}</span>
              </div>
            )}
          </div>

          <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors shrink-0" />
        </div>
      </Card>
    </Link>
  );
}
