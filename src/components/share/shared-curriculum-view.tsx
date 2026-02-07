"use client";

import { Badge } from "@/components/ui/badge";
import { CurriculumStats } from "@/components/curriculum/curriculum-stats";
import { DependencyTimelineToggle } from "@/components/curriculum/dependency-timeline-toggle";
import { SharedPhaseCard } from "./shared-phase-card";
import { STATUS_COLORS, STATUS_LABELS } from "@/lib/constants";
import { calculateCurrentWeek } from "@/lib/utils";
import { isPhaseBlocked } from "@/lib/dependency-utils";
import type { CurriculumWithDetails } from "@/types";

interface SharedCurriculumViewProps {
  curriculum: CurriculumWithDetails;
  token: string;
}

export function SharedCurriculumView({ curriculum, token }: SharedCurriculumViewProps) {
  const currentWeek = calculateCurrentWeek(curriculum.startDate);

  return (
    <div>
      <div className="mb-8">
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            {curriculum.icon && <span className="text-3xl">{curriculum.icon}</span>}
            <div className="min-w-0">
              <h1 className="font-mono text-2xl font-bold tracking-tight truncate">{curriculum.name}</h1>
              {curriculum.description && (
                <p className="text-sm text-muted-foreground mt-1">{curriculum.description}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {currentWeek > 0 && (
              <Badge variant="outline" className="font-mono">Week {currentWeek}</Badge>
            )}
            <Badge variant="outline" className={STATUS_COLORS[curriculum.status]}>
              {STATUS_LABELS[curriculum.status]}
            </Badge>
          </div>
        </div>
      </div>

      <CurriculumStats curriculum={curriculum} />

      {curriculum.phases.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          <p>No phases in this curriculum.</p>
        </div>
      ) : (
        <div className="space-y-3 mb-6">
          <h2 className="font-mono text-lg font-semibold">Phases</h2>
          <div className="space-y-3">
            {curriculum.phases.map((phase) => (
              <SharedPhaseCard
                key={phase.id}
                phase={phase}
                token={token}
                curriculumColor={curriculum.color}
                isBlocked={isPhaseBlocked(phase, curriculum.phases)}
              />
            ))}
          </div>
        </div>
      )}

      <DependencyTimelineToggle phases={curriculum.phases} />
    </div>
  );
}
