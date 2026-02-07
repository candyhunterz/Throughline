import { getDashboardCurriculums, getDashboardStats } from "@/queries/dashboard";
import { getHeatmapData } from "@/queries/heatmap";
import { getWeeklyReview } from "@/queries/weekly-review";
import { GlobalStatsBar } from "@/components/dashboard/global-stats-bar";
import { CurriculumGrid } from "@/components/dashboard/curriculum-grid";
import { NewCurriculumDialog } from "@/components/dashboard/new-curriculum-dialog";
import { QuickLogDialog } from "@/components/dashboard/quick-log-dialog";
import { WeeklyReviewCard } from "@/components/dashboard/weekly-review-card";
import { ActivityHeatmap } from "@/components/dashboard/activity-heatmap";
import { Plus } from "lucide-react";

export default async function Home() {
  const [curriculums, stats, heatmapData, weeklyReview] = await Promise.all([
    getDashboardCurriculums(),
    getDashboardStats(),
    getHeatmapData(),
    getWeeklyReview(),
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="font-mono text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-1">Your learning journeys at a glance</p>
        </div>
        <div className="flex items-center gap-3">
          <QuickLogDialog curriculums={curriculums} />
          <NewCurriculumDialog />
        </div>
      </div>

      <GlobalStatsBar stats={stats} />

      <WeeklyReviewCard data={weeklyReview} />

      <div className="my-6">
        <ActivityHeatmap data={heatmapData} />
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
