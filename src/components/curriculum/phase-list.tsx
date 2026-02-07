"use client";

import { SortablePhaseList } from "./sortable-phase-list";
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

  return <SortablePhaseList curriculum={curriculum} />;
}
