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
  } catch {
    // If the invite is invalid/expired, just redirect to home
  }

  redirect("/");
}
