import type { Curriculum, Phase, Topic, TimeLog, Note, Achievement, Friendship } from "@/generated/prisma/client";

export type PhaseWithDetails = Phase & {
  topics: Topic[];
  timeLogs: TimeLog[];
  notes: Note[];
  _count?: {
    topics: number;
    timeLogs: number;
    notes: number;
  };
};

export type CurriculumWithPhases = Curriculum & {
  phases: Phase[];
};

export type CurriculumWithDetails = Curriculum & {
  phases: PhaseWithDetails[];
  timeLogs: TimeLog[];
  achievements: Achievement[];
};

export type DashboardCurriculum = Curriculum & {
  phases: (Phase & {
    topics: { completed: boolean }[];
    _count: { timeLogs: number };
  })[];
  timeLogs: { minutes: number; date: Date }[];
  _count: {
    phases: number;
  };
};

export type DashboardStats = {
  totalHoursThisWeek: number;
  streak: number;
  activeCurriculums: number;
};

export type ScheduleEntry = {
  id: number;
  curriculumId: number;
  curriculumName: string;
  curriculumColor: string;
  phaseName: string | null;
  date: Date;
  minutes: number;
  description: string | null;
};

export type ResourceEntry = {
  topicId: number;
  topicName: string;
  courseName: string | null;
  resourceUrl: string | null;
  cost: number | null;
  completed: boolean;
  phaseName: string;
  phaseId: number;
  curriculumName: string;
  curriculumId: number;
  curriculumColor: string;
};

export type WeeklyReviewData = {
  thisWeek: { curriculumId: number; curriculumName: string; color: string; minutes: number }[];
  lastWeek: { curriculumId: number; curriculumName: string; color: string; minutes: number }[];
  topicsCompletedThisWeek: number;
  topicsCompletedLastWeek: number;
  streak: number;
  weeklyGoalMinutes: number;
  totalMinutesThisWeek: number;
  weeklyDaysGoal: number;
  studyDaysThisWeek: number;
  activeDays: number[];
};

export type FriendActivityItem = {
  id: number;
  type: string;
  userId: string;
  userName: string;
  userImage: string | null;
  curriculumName: string;
  curriculumIcon: string | null;
  targetName: string;
  kudosCount: number;
  hasGivenKudos: boolean;
  createdAt: Date;
};

export type FriendRequest = {
  id: number;
  senderName: string;
  senderEmail: string;
  senderImage: string | null;
  createdAt: Date;
};

export type FriendListItem = {
  friendshipId: number;
  userId: string;
  name: string;
  email: string;
  image: string | null;
  friendsSince: Date;
};

export type FriendProfile = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  joinedAt: Date;
  friendsSince: Date;
  curriculums: DashboardCurriculum[];
};
