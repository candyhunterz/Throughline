import { notFound } from "next/navigation";
import Link from "next/link";
import { getFriendCurriculum } from "@/queries/friends";
import { SharedCurriculumView } from "@/components/share/shared-curriculum-view";
import { ArrowLeft } from "lucide-react";

interface PageProps {
  params: Promise<{ id: string; curriculumId: string }>;
}

export default async function FriendCurriculumPage({ params }: PageProps) {
  const { id, curriculumId } = await params;
  const curriculum = await getFriendCurriculum(id, parseInt(curriculumId));

  if (!curriculum) notFound();

  const linkPrefix = `/friend/${id}/curriculum/${curriculumId}`;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <Link
        href={`/friend/${id}`}
        className="text-sm text-muted-foreground hover:text-foreground flex items-center gap-1 mb-6"
      >
        <ArrowLeft className="h-3 w-3" />
        Back to profile
      </Link>
      <SharedCurriculumView curriculum={curriculum} linkPrefix={linkPrefix} />
    </div>
  );
}
