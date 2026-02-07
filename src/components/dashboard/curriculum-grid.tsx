"use client";

import { CurriculumCard } from "./curriculum-card";
import type { DashboardCurriculum } from "@/types";

interface CurriculumGridProps {
  curriculums: DashboardCurriculum[];
}

export function CurriculumGrid({ curriculums }: CurriculumGridProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {curriculums.map((curriculum) => (
        <CurriculumCard key={curriculum.id} curriculum={curriculum} />
      ))}
    </div>
  );
}
