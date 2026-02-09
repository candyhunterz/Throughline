import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-helpers";
import type { FriendActivityItem, FriendRequest, FriendListItem, FriendProfile, CurriculumWithDetails, PhaseWithDetails } from "@/types";

export async function getFriendActivity(limit = 20): Promise<FriendActivityItem[]> {
  const userId = await requireAuth();

  // Get accepted friend IDs
  const friendships = await prisma.friendship.findMany({
    where: {
      status: "accepted",
      OR: [{ senderId: userId }, { receiverId: userId }],
    },
    select: { senderId: true, receiverId: true },
  });

  const friendIds = friendships.map((f) =>
    f.senderId === userId ? f.receiverId : f.senderId
  );

  if (friendIds.length === 0) return [];

  const hiddenCurriculumIds = (
    await prisma.curriculum.findMany({
      where: { userId: { in: friendIds }, friendVisible: false },
      select: { id: true },
    })
  ).map((c) => c.id);

  const activities = await prisma.activity.findMany({
    where: {
      userId: { in: friendIds },
      ...(hiddenCurriculumIds.length > 0 && {
        curriculumId: { notIn: hiddenCurriculumIds },
      }),
    },
    include: {
      user: { select: { name: true, image: true } },
      kudos: { select: { fromUserId: true } },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return activities.map((a) => ({
    id: a.id,
    type: a.type,
    userId: a.userId,
    userName: a.user.name || "Unknown",
    userImage: a.user.image,
    curriculumName: a.curriculumName,
    curriculumIcon: a.curriculumIcon,
    targetName: a.targetName,
    kudosCount: a.kudos.length,
    hasGivenKudos: a.kudos.some((k) => k.fromUserId === userId),
    createdAt: a.createdAt,
  }));
}

export async function getFriendRequests(): Promise<FriendRequest[]> {
  const userId = await requireAuth();

  const requests = await prisma.friendship.findMany({
    where: { receiverId: userId, status: "pending" },
    include: {
      sender: { select: { name: true, email: true, image: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return requests.map((r) => ({
    id: r.id,
    senderName: r.sender.name || "Unknown",
    senderEmail: r.sender.email,
    senderImage: r.sender.image,
    createdAt: r.createdAt,
  }));
}

export async function getFriendsList(): Promise<FriendListItem[]> {
  const userId = await requireAuth();

  const friendships = await prisma.friendship.findMany({
    where: {
      status: "accepted",
      OR: [{ senderId: userId }, { receiverId: userId }],
    },
    include: {
      sender: { select: { id: true, name: true, email: true, image: true } },
      receiver: { select: { id: true, name: true, email: true, image: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  return friendships.map((f) => {
    const friend = f.senderId === userId ? f.receiver : f.sender;
    return {
      friendshipId: f.id,
      userId: friend.id,
      name: friend.name || "Unknown",
      email: friend.email,
      image: friend.image,
      friendsSince: f.updatedAt,
    };
  });
}

export async function getFriendRequestCount(): Promise<number> {
  const userId = await requireAuth();

  return prisma.friendship.count({
    where: { receiverId: userId, status: "pending" },
  });
}

export async function getFriendProfile(friendId: string): Promise<FriendProfile | null> {
  const userId = await requireAuth();

  // Verify they are accepted friends
  const friendship = await prisma.friendship.findFirst({
    where: {
      status: "accepted",
      OR: [
        { senderId: userId, receiverId: friendId },
        { senderId: friendId, receiverId: userId },
      ],
    },
  });

  if (!friendship) return null;

  const user = await prisma.user.findUnique({
    where: { id: friendId },
    select: { id: true, name: true, email: true, image: true, createdAt: true },
  });

  if (!user) return null;

  const curriculums = await prisma.curriculum.findMany({
    where: { userId: friendId, friendVisible: true },
    include: {
      phases: {
        orderBy: { phaseNumber: "asc" },
        include: {
          topics: { select: { completed: true } },
          _count: { select: { timeLogs: true } },
        },
      },
      timeLogs: { select: { minutes: true, date: true } },
      _count: { select: { phases: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  const friendsSince = friendship.updatedAt;

  return {
    id: user.id,
    name: user.name || "Unknown",
    email: user.email,
    image: user.image,
    joinedAt: user.createdAt,
    friendsSince,
    curriculums,
  };
}

async function verifyFriendship(userId: string, friendId: string): Promise<boolean> {
  const friendship = await prisma.friendship.findFirst({
    where: {
      status: "accepted",
      OR: [
        { senderId: userId, receiverId: friendId },
        { senderId: friendId, receiverId: userId },
      ],
    },
  });
  return !!friendship;
}

export async function getFriendCurriculum(friendId: string, curriculumId: number): Promise<CurriculumWithDetails | null> {
  const userId = await requireAuth();
  if (!(await verifyFriendship(userId, friendId))) return null;

  return prisma.curriculum.findFirst({
    where: { id: curriculumId, userId: friendId, friendVisible: true },
    include: {
      phases: {
        orderBy: { phaseNumber: "asc" },
        include: {
          topics: { orderBy: { sortOrder: "asc" } },
          timeLogs: true,
          notes: { orderBy: { createdAt: "desc" } },
          _count: { select: { topics: true, timeLogs: true, notes: true } },
        },
      },
      timeLogs: true,
      achievements: { orderBy: { date: "desc" } },
    },
  });
}

export async function getFriendPhase(friendId: string, curriculumId: number, phaseId: number): Promise<{ phase: PhaseWithDetails; curriculumName: string; curriculumColor: string } | null> {
  const userId = await requireAuth();
  if (!(await verifyFriendship(userId, friendId))) return null;

  const curriculum = await prisma.curriculum.findFirst({
    where: { id: curriculumId, userId: friendId, friendVisible: true },
    select: { name: true, color: true },
  });

  if (!curriculum) return null;

  const phase = await prisma.phase.findFirst({
    where: { id: phaseId, curriculumId },
    include: {
      topics: { orderBy: { sortOrder: "asc" } },
      timeLogs: { orderBy: { date: "desc" } },
      notes: { orderBy: [{ pinned: "desc" }, { createdAt: "desc" }] },
    },
  });

  if (!phase) return null;

  return {
    phase,
    curriculumName: curriculum.name,
    curriculumColor: curriculum.color,
  };
}
