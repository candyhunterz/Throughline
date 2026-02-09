"use client";

import { Badge } from "@/components/ui/badge";
import { CurriculumStats } from "@/components/curriculum/curriculum-stats";
import { DependencyTimelineToggle } from "@/components/curriculum/dependency-timeline-toggle";
import { SharedPhaseCard } from "./shared-phase-card";
import { Card } from "@/components/ui/card";
import { STATUS_COLORS, STATUS_LABELS, ACHIEVEMENT_TYPE_LABELS, ACHIEVEMENT_TYPE_ICONS } from "@/lib/constants";
import { ExternalLink } from "lucide-react";
import { calculateCurrentWeek } from "@/lib/utils";
import { isPhaseBlocked } from "@/lib/dependency-utils";
import type { CurriculumWithDetails } from "@/types";

interface SharedCurriculumViewProps {
  curriculum: CurriculumWithDetails;
  token?: string;
  linkPrefix?: string;
}

export function SharedCurriculumView({ curriculum, token, linkPrefix }: SharedCurriculumViewProps) {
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
                linkPrefix={linkPrefix}
                curriculumColor={curriculum.color}
                isBlocked={isPhaseBlocked(phase, curriculum.phases)}
              />
            ))}
          </div>
        </div>
      )}

      {curriculum.achievements.length > 0 && (
        <div className="space-y-3 mb-6">
          <h2 className="font-mono text-lg font-semibold">Achievements</h2>
          <div className="space-y-2">
            {curriculum.achievements.map((achievement) => {
              const icon = ACHIEVEMENT_TYPE_ICONS[achievement.type] ?? ACHIEVEMENT_TYPE_ICONS.other;
              const label = ACHIEVEMENT_TYPE_LABELS[achievement.type] ?? ACHIEVEMENT_TYPE_LABELS.other;
              const phase = achievement.phaseId
                ? curriculum.phases.find((p) => p.id === achievement.phaseId)
                : null;

              return (
                <Card key={achievement.id} className="p-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="text-xl leading-none mt-0.5 shrink-0">{icon}</span>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-sm">{achievement.title}</span>
                        <Badge variant="outline" className="text-xs">{label}</Badge>
                      </div>
                      {achievement.url && (
                        <a
                          href={achievement.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-blue-400 hover:underline inline-flex items-center gap-1"
                        >
                          {achievement.url}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {achievement.description && (
                        <p className="text-xs text-muted-foreground">{achievement.description}</p>
                      )}
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>{new Date(achievement.date).toLocaleDateString()}</span>
                        {phase && (
                          <>
                            <span>&middot;</span>
                            <span>{phase.name}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      <DependencyTimelineToggle phases={curriculum.phases} />
    </div>
  );
}
