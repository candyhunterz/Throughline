"use client";

import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { formatMinutesToHours, calculateCurrentWeek } from "@/lib/utils";
import { STATUS_COLORS, STATUS_LABELS } from "@/lib/constants";
import type { DashboardCurriculum } from "@/types";

interface CurriculumCardProps {
  curriculum: DashboardCurriculum;
}

export function CurriculumCard({ curriculum }: CurriculumCardProps) {
  const completedPhases = curriculum.phases.filter((p) => p.status === "complete").length;
  const totalPhases = curriculum.phases.length;
  const progressPercent = totalPhases > 0 ? (completedPhases / totalPhases) * 100 : 0;

  const totalMinutes = curriculum.timeLogs.reduce((sum, log) => sum + log.minutes, 0);
  const totalEstimated = curriculum.phases.reduce((sum, p) => sum + (p.estimatedHours ?? 0), 0);

  const currentWeek = calculateCurrentWeek(curriculum.startDate);

  return (
    <Link href={`/curriculum/${curriculum.id}`}>
      <Card className="p-5 hover:bg-accent/50 active:bg-accent/70 transition-colors cursor-pointer group relative overflow-hidden">
        <div
          className="absolute top-0 left-0 w-1 h-full"
          style={{ backgroundColor: curriculum.color }}
        />
        <div className="pl-3">
          <div className="flex items-start justify-between mb-3">
            <div className="flex items-center gap-2">
              {curriculum.icon && (
                <span className="text-lg">{curriculum.icon}</span>
              )}
              <h3 className="font-mono font-semibold text-sm group-hover:text-primary transition-colors">
                {curriculum.name}
              </h3>
            </div>
            <Badge variant="outline" className={STATUS_COLORS[curriculum.status]}>
              {STATUS_LABELS[curriculum.status]}
            </Badge>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs text-muted-foreground mb-1">
                <span>{completedPhases}/{totalPhases} phases</span>
                <span>{Math.round(progressPercent)}%</span>
              </div>
              <Progress value={progressPercent} className="h-1.5" />
            </div>

            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{formatMinutesToHours(totalMinutes)} / {totalEstimated}h logged</span>
              {currentWeek > 0 && <span className="font-mono">Week {currentWeek}</span>}
            </div>
          </div>
        </div>
      </Card>
    </Link>
  );
}
