import { notFound } from "next/navigation";
import { getCurriculum } from "@/queries/curriculum";
import { CurriculumHeader } from "@/components/curriculum/curriculum-header";
import { CurriculumStats } from "@/components/curriculum/curriculum-stats";
import { PhaseList } from "@/components/curriculum/phase-list";
import { AddPhaseForm } from "@/components/curriculum/add-phase-form";
import { DependencyTimelineToggle } from "@/components/curriculum/dependency-timeline-toggle";
import { AchievementsSection } from "@/components/curriculum/achievements-section";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function CurriculumPage({ params }: PageProps) {
  const { id } = await params;
  const curriculum = await getCurriculum(parseInt(id));

  if (!curriculum) notFound();

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <CurriculumHeader curriculum={curriculum} />
      <CurriculumStats curriculum={curriculum} />
      <PhaseList curriculum={curriculum} />
      <AchievementsSection
        achievements={curriculum.achievements}
        phases={curriculum.phases}
        curriculumId={curriculum.id}
      />
      <DependencyTimelineToggle phases={curriculum.phases} />
      <AddPhaseForm curriculumId={curriculum.id} />
    </div>
  );
}
