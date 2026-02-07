import { notFound } from "next/navigation";
import { getPhase } from "@/queries/phase";
import { getCurriculum } from "@/queries/curriculum";
import { PhaseHeader } from "@/components/phase/phase-header";
import { TopicChecklist } from "@/components/phase/topic-checklist";
import { AddTopicForm } from "@/components/phase/add-topic-form";
import { TimeLogSection } from "@/components/phase/time-log-section";
import { NotesSection } from "@/components/phase/notes-section";
import { Separator } from "@/components/ui/separator";

interface PageProps {
  params: Promise<{ id: string; phaseId: string }>;
}

export default async function PhasePage({ params }: PageProps) {
  const { id, phaseId } = await params;
  const curriculumId = parseInt(id);
  const phaseIdNum = parseInt(phaseId);

  const [phase, curriculum] = await Promise.all([
    getPhase(phaseIdNum, curriculumId),
    getCurriculum(curriculumId),
  ]);

  if (!phase || !curriculum) notFound();

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <PhaseHeader
        phase={phase}
        curriculumId={curriculumId}
        curriculumName={curriculum.name}
        curriculumColor={curriculum.color}
      />

      <div className="space-y-8">
        <section>
          <h2 className="font-mono text-lg font-semibold mb-4">Topics</h2>
          <TopicChecklist
            topics={phase.topics}
            curriculumId={curriculumId}
            phaseId={phaseIdNum}
          />
          <AddTopicForm curriculumId={curriculumId} phaseId={phaseIdNum} />
        </section>

        <Separator />

        <section>
          <TimeLogSection
            timeLogs={phase.timeLogs}
            curriculumId={curriculumId}
            phaseId={phaseIdNum}
          />
        </section>

        <Separator />

        <section>
          <NotesSection
            notes={phase.notes}
            curriculumId={curriculumId}
            phaseId={phaseIdNum}
          />
        </section>
      </div>
    </div>
  );
}
