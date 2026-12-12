"use server";

import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";
import { revalidatePath } from "next/cache";
import { randomBytes } from "crypto";

export async function sendFriendRequest(email: string) {
  const userId = await requireAuth();

  const targetUser = await prisma.user.findUnique({
    where: { email: email.toLowerCase().trim() },
  });
  if (!targetUser) throw new Error("No user found with that email");
  if (targetUser.id === userId) throw new Error("You can't add yourself");

  // Check for existing friendship in either direction
  const existing = await prisma.friendship.findFirst({
    where: {
      OR: [
        { senderId: userId, receiverId: targetUser.id },
        { senderId: targetUser.id, receiverId: userId },
      ],
    },
  });

  if (existing) {
    if (existing.status === "accepted") throw new Error("Already friends");
    if (existing.status === "pending") throw new Error("Friend request already pending");
    if (existing.status === "declined") {
      // Allow re-sending after a decline
      await prisma.friendship.update({
        where: { id: existing.id },
        data: { senderId: userId, receiverId: targetUser.id, status: "pending" },
      });
      revalidatePath("/");
      revalidatePath("/learning");
      return;
    }
  }

  await prisma.friendship.create({
    data: { senderId: userId, receiverId: targetUser.id },
  });

  revalidatePath("/");
  revalidatePath("/learning");
}

export async function acceptFriendRequest(friendshipId: number) {
  const userId = await requireAuth();

  const friendship = await prisma.friendship.findFirst({
    where: { id: friendshipId, receiverId: userId, status: "pending" },
  });
  if (!friendship) throw new Error("Friend request not found");

  await prisma.friendship.update({
    where: { id: friendshipId },
    data: { status: "accepted" },
  });

  revalidatePath("/");
  revalidatePath("/learning");
}

export async function declineFriendRequest(friendshipId: number) {
  const userId = await requireAuth();

  const friendship = await prisma.friendship.findFirst({
    where: { id: friendshipId, receiverId: userId, status: "pending" },
  });
  if (!friendship) throw new Error("Friend request not found");

  await prisma.friendship.update({
    where: { id: friendshipId },
    data: { status: "declined" },
  });

  revalidatePath("/");
  revalidatePath("/learning");
}

export async function removeFriend(friendshipId: number) {
  const userId = await requireAuth();

  const friendship = await prisma.friendship.findFirst({
    where: {
      id: friendshipId,
      OR: [{ senderId: userId }, { receiverId: userId }],
    },
  });
  if (!friendship) throw new Error("Friendship not found");

  await prisma.friendship.delete({
    where: { id: friendshipId },
  });

  revalidatePath("/");
  revalidatePath("/learning");
}

export async function generateFriendInvite(): Promise<string> {
  const userId = await requireAuth();

  const token = randomBytes(24).toString("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

  await prisma.friendInvite.create({
    data: { userId, token, expiresAt },
  });

  return token;
}

export async function acceptFriendInvite(token: string) {
  const userId = await requireAuth();

  const invite = await prisma.friendInvite.findUnique({
    where: { token },
  });
  if (!invite) throw new Error("Invalid invite link");
  if (invite.expiresAt < new Date()) throw new Error("Invite link has expired");
  if (invite.userId === userId) throw new Error("You can't accept your own invite");

  // Check for existing friendship
  const existing = await prisma.friendship.findFirst({
    where: {
      OR: [
        { senderId: userId, receiverId: invite.userId },
        { senderId: invite.userId, receiverId: userId },
      ],
    },
  });

  if (existing?.status === "accepted") throw new Error("Already friends");

  if (existing) {
    await prisma.friendship.update({
      where: { id: existing.id },
      data: { status: "accepted" },
    });
  } else {
    await prisma.friendship.create({
      data: {
        senderId: invite.userId,
        receiverId: userId,
        status: "accepted",
      },
    });
  }

  // Clean up used invite
  await prisma.friendInvite.delete({ where: { id: invite.id } });

  revalidatePath("/");
  revalidatePath("/learning");
}

export async function giveKudos(activityId: number, message?: string) {
  const userId = await requireAuth();

  const activity = await prisma.activity.findUnique({
    where: { id: activityId },
  });
  if (!activity) throw new Error("Activity not found");
  if (activity.userId === userId) throw new Error("You can't kudos yourself");

  // Verify they're friends
  const friendship = await prisma.friendship.findFirst({
    where: {
      status: "accepted",
      OR: [
        { senderId: userId, receiverId: activity.userId },
        { senderId: activity.userId, receiverId: userId },
      ],
    },
  });
  if (!friendship) throw new Error("You can only give kudos to friends");

  await prisma.kudos.create({
    data: {
      fromUserId: userId,
      toUserId: activity.userId,
      activityId,
      message: message || null,
    },
  });

  revalidatePath("/");
  revalidatePath("/learning");
}
