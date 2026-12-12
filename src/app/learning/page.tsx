import type { Metadata } from "next";
import { getDashboardCurriculums, getDashboardStats } from "@/queries/dashboard";
import { getHeatmapData } from "@/queries/heatmap";
import { getWeeklyReview } from "@/queries/weekly-review";
import { getNextUp } from "@/queries/next-up";
import { getFriendActivity, getFriendRequests, getFriendsList } from "@/queries/friends";
import { GlobalStatsBar } from "@/components/dashboard/global-stats-bar";
import { CurriculumGrid } from "@/components/dashboard/curriculum-grid";
import { NewCurriculumDialog } from "@/components/dashboard/new-curriculum-dialog";
import { QuickLogDialog } from "@/components/dashboard/quick-log-dialog";
import { NextUpCard } from "@/components/dashboard/next-up-card";
import { WeeklyReviewCard } from "@/components/dashboard/weekly-review-card";
import { ActivityHeatmap } from "@/components/dashboard/activity-heatmap";
import { FriendActivityFeed } from "@/components/dashboard/friend-activity-feed";
import { FriendRequestsPopover } from "@/components/dashboard/friend-requests-popover";
import { AddFriendDialog } from "@/components/dashboard/add-friend-dialog";
import { FriendsListDialog } from "@/components/dashboard/friends-list-dialog";
import { InviteToast } from "@/components/dashboard/invite-toast";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { BookOpen, Calendar, Plus } from "lucide-react";

export const metadata: Metadata = { title: "Learning · Throughline" };

export default async function LearningPage() {
  const [curriculums, stats, heatmapData, weeklyReview, nextUp, friendActivity, friendRequests, friendsList] = await Promise.all([
    getDashboardCurriculums(),
    getDashboardStats(),
    getHeatmapData(),
    getWeeklyReview(),
    getNextUp(),
    getFriendActivity(),
    getFriendRequests(),
    getFriendsList(),
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 overflow-x-hidden">
      <InviteToast />
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="font-mono text-2xl font-bold tracking-tight">Learning</h1>
          <p className="text-sm text-muted-foreground mt-1">Your learning journeys at a glance</p>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <Button variant="ghost" size="sm" asChild>
            <Link href="/schedule">
              <Calendar className="mr-2 h-4 w-4" aria-hidden />
              Schedule
            </Link>
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/resources">
              <BookOpen className="mr-2 h-4 w-4" aria-hidden />
              Resources
            </Link>
          </Button>
          <FriendsListDialog friends={friendsList} />
          <AddFriendDialog />
          <FriendRequestsPopover requests={friendRequests} />
          <QuickLogDialog curriculums={curriculums} />
          <NewCurriculumDialog />
        </div>
      </div>

      <GlobalStatsBar stats={stats} />

      <NextUpCard data={nextUp} />

      <WeeklyReviewCard data={weeklyReview} />

      <div className="my-6">
        <ActivityHeatmap data={heatmapData} />
      </div>

      <div className="mb-6">
        <FriendActivityFeed activities={friendActivity} />
      </div>

      {curriculums.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="rounded-full bg-primary/10 p-4 mb-4">
            <Plus className="h-8 w-8 text-primary" />
          </div>
          <h2 className="font-mono text-xl font-semibold mb-2">No curriculums yet</h2>
          <p className="text-muted-foreground mb-6 max-w-md">
            Create your first curriculum to start tracking your learning journey.
          </p>
          <NewCurriculumDialog />
        </div>
      ) : (
        <CurriculumGrid curriculums={curriculums} />
      )}
    </div>
  );
}
