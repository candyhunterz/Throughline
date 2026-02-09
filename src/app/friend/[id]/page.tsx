import { notFound } from "next/navigation";
import { getFriendProfile } from "@/queries/friends";
import { FriendProfileView } from "@/components/friend/friend-profile-view";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function FriendProfilePage({ params }: PageProps) {
  const { id } = await params;
  const profile = await getFriendProfile(id);

  if (!profile) notFound();

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <FriendProfileView profile={profile} />
    </div>
  );
}
