"use client";

import { Card } from "@/components/ui/card";
import { Clock, Flame, BookOpen } from "lucide-react";
import type { DashboardStats } from "@/types";

interface GlobalStatsBarProps {
  stats: DashboardStats;
}

export function GlobalStatsBar({ stats }: GlobalStatsBarProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
      <Card className="p-4 flex items-center gap-3">
        <div className="rounded-md bg-primary/10 p-2">
          <Clock className="h-5 w-5 text-primary" />
        </div>
        <div>
          <p className="text-sm text-muted-foreground">This week</p>
          <p className="font-mono text-lg font-bold">{stats.totalHoursThisWeek.toFixed(1)}h</p>
        </div>
      </Card>
      <Card className="p-4 flex items-center gap-3">
        <div className="rounded-md bg-orange-500/10 p-2">
          <Flame className="h-5 w-5 text-orange-500" />
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Streak</p>
          <p className="font-mono text-lg font-bold">{stats.streak} day{stats.streak !== 1 ? "s" : ""}</p>
        </div>
      </Card>
      <Card className="p-4 flex items-center gap-3">
        <div className="rounded-md bg-blue-500/10 p-2">
          <BookOpen className="h-5 w-5 text-blue-500" />
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Active</p>
          <p className="font-mono text-lg font-bold">{stats.activeCurriculums} curriculum{stats.activeCurriculums !== 1 ? "s" : ""}</p>
        </div>
      </Card>
    </div>
  );
}
