"use client";

import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { formatMinutesToHours, calculateStreak } from "@/lib/utils";
import { Clock, Target, Flame, DollarSign } from "lucide-react";
import type { CurriculumWithDetails } from "@/types";

interface CurriculumStatsProps {
  curriculum: CurriculumWithDetails;
}

export function CurriculumStats({ curriculum }: CurriculumStatsProps) {
  const completedPhases = curriculum.phases.filter((p) => p.status === "complete").length;
  const totalPhases = curriculum.phases.length;
  const progressPercent = totalPhases > 0 ? (completedPhases / totalPhases) * 100 : 0;

  const totalMinutes = curriculum.timeLogs.reduce((sum, log) => sum + log.minutes, 0);
  const totalEstimatedHours = curriculum.phases.reduce((sum, p) => sum + p.estimatedHours, 0);

  const streak = calculateStreak(curriculum.timeLogs.map((l) => l.date));

  const totalCost = curriculum.phases
    .flatMap((p) => p.topics)
    .reduce((sum, t) => sum + (t.cost ?? 0), 0);

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-2">
          <Target className="h-4 w-4 text-primary" />
          <span className="text-xs text-muted-foreground">Progress</span>
        </div>
        <p className="font-mono text-lg font-bold">{completedPhases}/{totalPhases} phases</p>
        <Progress value={progressPercent} className="h-1.5 mt-2" />
      </Card>

      <Card className="p-4">
        <div className="flex items-center gap-2 mb-2">
          <Clock className="h-4 w-4 text-primary" />
          <span className="text-xs text-muted-foreground">Hours</span>
        </div>
        <p className="font-mono text-lg font-bold">{formatMinutesToHours(totalMinutes)}</p>
        <p className="text-xs text-muted-foreground mt-1">of {totalEstimatedHours}h estimated</p>
      </Card>

      <Card className="p-4">
        <div className="flex items-center gap-2 mb-2">
          <Flame className="h-4 w-4 text-orange-500" />
          <span className="text-xs text-muted-foreground">Streak</span>
        </div>
        <p className="font-mono text-lg font-bold">{streak} day{streak !== 1 ? "s" : ""}</p>
        {curriculum.weeklyHourGoal && (
          <p className="text-xs text-muted-foreground mt-1">{curriculum.weeklyHourGoal}h/week goal</p>
        )}
      </Card>

      <Card className="p-4">
        <div className="flex items-center gap-2 mb-2">
          <DollarSign className="h-4 w-4 text-green-500" />
          <span className="text-xs text-muted-foreground">Cost</span>
        </div>
        <p className="font-mono text-lg font-bold">${totalCost.toFixed(0)}</p>
        {curriculum.budget && (
          <p className="text-xs text-muted-foreground mt-1">of ${curriculum.budget} budget</p>
        )}
      </Card>
    </div>
  );
}
