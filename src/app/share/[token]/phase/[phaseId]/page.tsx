import { notFound } from "next/navigation";
import { getSharedCurriculum, getSharedPhase } from "@/queries/share";
import { SharedPhaseView } from "@/components/share/shared-phase-view";

interface PageProps {
  params: Promise<{ token: string; phaseId: string }>;
}

export default async function SharedPhasePage({ params }: PageProps) {
  const { token, phaseId } = await params;
  const phaseIdNum = parseInt(phaseId);

  const [phase, curriculum] = await Promise.all([
    getSharedPhase(token, phaseIdNum),
    getSharedCurriculum(token),
  ]);

  if (!phase || !curriculum) notFound();

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 mb-6 text-sm text-primary">
        You&apos;re viewing a shared curriculum
      </div>
      <SharedPhaseView
        phase={phase}
        token={token}
        curriculumName={curriculum.name}
        curriculumColor={curriculum.color}
      />
    </div>
  );
}
