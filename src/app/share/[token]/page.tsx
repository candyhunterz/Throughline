import { notFound } from "next/navigation";
import { getSharedCurriculum } from "@/queries/share";
import { SharedCurriculumView } from "@/components/share/shared-curriculum-view";

interface PageProps {
  params: Promise<{ token: string }>;
}

export default async function SharedCurriculumPage({ params }: PageProps) {
  const { token } = await params;
  const curriculum = await getSharedCurriculum(token);

  if (!curriculum) notFound();

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 mb-6 text-sm text-primary">
        You&apos;re viewing a shared curriculum
      </div>
      <SharedCurriculumView curriculum={curriculum} token={token} />
    </div>
  );
}
