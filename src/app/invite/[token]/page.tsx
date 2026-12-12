import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { acceptFriendInvite } from "@/actions/friend";

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const session = await auth();

  if (!session?.user?.id) {
    redirect(`/login?callbackUrl=/invite/${token}`);
  }

  try {
    await acceptFriendInvite(token);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid invite link";
    redirect(`/learning?invite_error=${encodeURIComponent(message)}`);
  }

  redirect("/learning?invite_accepted=true");
}
