"use client";

import { PhaseCard } from "./phase-card";
import type { CurriculumWithDetails } from "@/types";

interface PhaseListProps {
  curriculum: CurriculumWithDetails;
}

export function PhaseList({ curriculum }: PhaseListProps) {
  if (curriculum.phases.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <p>No phases yet. Add your first phase below.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3 mb-6">
      <h2 className="font-mono text-lg font-semibold">Phases</h2>
      {curriculum.phases.map((phase, index) => (
        <PhaseCard
          key={phase.id}
          phase={phase}
          curriculumId={curriculum.id}
          curriculumColor={curriculum.color}
          isFirst={index === 0}
          isLast={index === curriculum.phases.length - 1}
        />
      ))}
    </div>
  );
}
