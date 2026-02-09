"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { TrendingUp, TrendingDown, Minus, ChevronDown, ChevronUp, Flame } from "lucide-react";
import { formatMinutesToHours } from "@/lib/utils";
import type { WeeklyReviewData } from "@/queries/weekly-review";

interface WeeklyReviewCardProps {
  data: WeeklyReviewData;
}

function TrendIcon({ current, previous }: { current: number; previous: number }) {
  if (current > previous) return <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />;
  if (current < previous) return <TrendingDown className="h-3.5 w-3.5 text-red-400" />;
  return <Minus className="h-3.5 w-3.5 text-muted-foreground" />;
}

export function WeeklyReviewCard({ data }: WeeklyReviewCardProps) {
  const {
    thisWeek,
    lastWeek,
    topicsCompletedThisWeek,
    topicsCompletedLastWeek,
    streak,
    weeklyGoalMinutes,
    totalMinutesThisWeek,
  } = data;

  const [expanded, setExpanded] = useState(false);

  const goalProgress = weeklyGoalMinutes > 0
    ? Math.min(100, Math.round((totalMinutesThisWeek / weeklyGoalMinutes) * 100))
    : 0;

  // Build combined curriculum list (union of this/last week)
  const lastWeekMap = new Map(lastWeek.map((c) => [c.curriculumId, c.minutes]));
  const allCurriculumIds = new Set([
    ...thisWeek.map((c) => c.curriculumId),
    ...lastWeek.map((c) => c.curriculumId),
  ]);

  const curriculumRows = Array.from(allCurriculumIds).map((id) => {
    const tw = thisWeek.find((c) => c.curriculumId === id);
    const lw = lastWeek.find((c) => c.curriculumId === id);
    return {
      curriculumId: id,
      name: tw?.curriculumName ?? lw?.curriculumName ?? "Unknown",
      color: tw?.color ?? lw?.color ?? "#888",
      thisWeekMinutes: tw?.minutes ?? 0,
      lastWeekMinutes: lw?.minutes ?? 0,
    };
  });

  const maxMinutes = Math.max(
    ...curriculumRows.map((r) => Math.max(r.thisWeekMinutes, r.lastWeekMinutes)),
    1
  );

  return (
    <Card
      className="p-5 cursor-pointer hover:bg-accent/50 active:bg-accent/70 transition-colors"
      onClick={() => setExpanded(!expanded)}
    >
      <div className="w-full flex items-center justify-between">
        <h3 className="font-mono font-semibold text-sm">Weekly Review</h3>
        {expanded ? (
          <ChevronUp className="h-4 w-4 text-muted-foreground" />
        ) : (
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        )}
      </div>

      {/* Summary row always visible */}
      <div className="mt-3 grid grid-cols-3 gap-4 text-center">
        <div>
          <p className="text-xs text-muted-foreground">This Week</p>
          <p className="font-mono font-bold text-sm">
            {formatMinutesToHours(totalMinutesThisWeek)}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Topics</p>
          <div className="flex items-center justify-center gap-1">
            <p className="font-mono font-bold text-sm">{topicsCompletedThisWeek}</p>
            <TrendIcon current={topicsCompletedThisWeek} previous={topicsCompletedLastWeek} />
          </div>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Streak</p>
          <div className="flex items-center justify-center gap-1">
            <Flame className="h-3.5 w-3.5 text-orange-500" />
            <p className="font-mono font-bold text-sm">{streak}d</p>
          </div>
        </div>
      </div>

      {expanded && (
        <div className="mt-5 space-y-5">
          {/* Weekly goal progress */}
          {weeklyGoalMinutes > 0 && (
            <div>
              <div className="flex justify-between text-xs text-muted-foreground mb-1.5">
                <span>Weekly Goal</span>
                <span>
                  {formatMinutesToHours(totalMinutesThisWeek)} / {formatMinutesToHours(weeklyGoalMinutes)}
                </span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${goalProgress}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground mt-1 text-right">{goalProgress}%</p>
            </div>
          )}

          {/* Per-curriculum bars */}
          {curriculumRows.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                By Curriculum
              </h4>
              {curriculumRows.map((row) => {
                const twPct = Math.round((row.thisWeekMinutes / maxMinutes) * 100);
                const lwPct = Math.round((row.lastWeekMinutes / maxMinutes) * 100);
                return (
                  <div key={row.curriculumId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="truncate font-medium">{row.name}</span>
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-muted-foreground">
                          {formatMinutesToHours(row.thisWeekMinutes)}
                        </span>
                        <TrendIcon
                          current={row.thisWeekMinutes}
                          previous={row.lastWeekMinutes}
                        />
                      </div>
                    </div>
                    <div className="space-y-0.5">
                      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${twPct}%`,
                            backgroundColor: row.color,
                          }}
                        />
                      </div>
                      <div className="h-1 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all opacity-40"
                          style={{
                            width: `${lwPct}%`,
                            backgroundColor: row.color,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
              <p className="text-[10px] text-muted-foreground">
                Top bar = this week, faded bar = last week
              </p>
            </div>
          )}

          {/* Topics comparison */}
          <div className="flex items-center justify-between text-xs border-t pt-3">
            <span className="text-muted-foreground">Topics completed</span>
            <div className="flex items-center gap-2">
              <span className="font-mono">
                {topicsCompletedThisWeek} vs {topicsCompletedLastWeek}
              </span>
              <TrendIcon current={topicsCompletedThisWeek} previous={topicsCompletedLastWeek} />
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
