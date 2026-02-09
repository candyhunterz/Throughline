import { notFound } from "next/navigation";
import { getFriendPhase } from "@/queries/friends";
import { SharedPhaseView } from "@/components/share/shared-phase-view";

interface PageProps {
  params: Promise<{ id: string; curriculumId: string; phaseId: string }>;
}

export default async function FriendPhasePage({ params }: PageProps) {
  const { id, curriculumId, phaseId } = await params;
  const result = await getFriendPhase(id, parseInt(curriculumId), parseInt(phaseId));

  if (!result) notFound();

  const backHref = `/friend/${id}/curriculum/${curriculumId}`;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <SharedPhaseView
        phase={result.phase}
        backHref={backHref}
        curriculumName={result.curriculumName}
        curriculumColor={result.curriculumColor}
      />
    </div>
  );
}
