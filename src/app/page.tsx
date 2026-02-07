import { getDashboardCurriculums, getDashboardStats } from "@/queries/dashboard";
import { GlobalStatsBar } from "@/components/dashboard/global-stats-bar";
import { CurriculumGrid } from "@/components/dashboard/curriculum-grid";
import { NewCurriculumDialog } from "@/components/dashboard/new-curriculum-dialog";
import { QuickLogDialog } from "@/components/dashboard/quick-log-dialog";
import { Plus, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";

export default async function Home() {
  const [curriculums, stats] = await Promise.all([
    getDashboardCurriculums(),
    getDashboardStats(),
  ]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="flex items-center justify-between mb-8">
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
