"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { format, startOfWeek, addDays, addWeeks, subWeeks, isToday } from "date-fns";
import { formatMinutesToHours, cn } from "@/lib/utils";
import type { ScheduleEntry } from "@/types";

interface WeekCalendarProps {
  entries: ScheduleEntry[];
  curriculums: { id: number; name: string; color: string }[];
  weekOffset: number;
}

export function WeekCalendar({ entries, curriculums, weekOffset }: WeekCalendarProps) {
  const router = useRouter();
  const [hiddenCurriculums, setHiddenCurriculums] = useState<Set<number>>(new Set());

  const now = new Date();
  const baseWeekStart = weekOffset === 0
    ? startOfWeek(now, { weekStartsOn: 1 })
    : weekOffset > 0
    ? startOfWeek(addWeeks(now, weekOffset), { weekStartsOn: 1 })
    : startOfWeek(subWeeks(now, Math.abs(weekOffset)), { weekStartsOn: 1 });

  const days = Array.from({ length: 7 }, (_, i) => addDays(baseWeekStart, i));

  function navigate(direction: number) {
    const newOffset = weekOffset + direction;
    router.push(newOffset === 0 ? "/schedule" : `/schedule?week=${newOffset}`);
  }

  function toggleCurriculum(id: number) {
    setHiddenCurriculums((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const filteredEntries = entries.filter((e) => !hiddenCurriculums.has(e.curriculumId));

  const totalWeekMinutes = filteredEntries.reduce((sum, e) => sum + e.minutes, 0);

  return (
    <div>
      {/* Navigation */}
      <div className="flex items-center justify-between mb-6">
        <Button variant="outline" size="icon" className="sm:hidden shrink-0" onClick={() => navigate(-1)}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <Button variant="outline" size="sm" className="hidden sm:inline-flex" onClick={() => navigate(-1)}>
          <ChevronLeft className="h-4 w-4 mr-1" /> Previous
        </Button>
        <div className="text-center min-w-0">
          <p className="font-mono font-semibold text-sm sm:text-base">
            {format(days[0], "MMM d")} – {format(days[6], "MMM d, yyyy")}
          </p>
          <p className="text-xs text-muted-foreground">
            {totalWeekMinutes > 0 ? `${formatMinutesToHours(totalWeekMinutes)} logged` : "No time logged"}
            {weekOffset === 0 && " · Current week"}
          </p>
        </div>
        <Button variant="outline" size="icon" className="sm:hidden shrink-0" onClick={() => navigate(1)}>
          <ChevronRight className="h-4 w-4" />
        </Button>
        <Button variant="outline" size="sm" className="hidden sm:inline-flex" onClick={() => navigate(1)}>
          Next <ChevronRight className="h-4 w-4 ml-1" />
        </Button>
      </div>

      {/* Curriculum filter chips */}
      {curriculums.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-6">
          {curriculums.map((c) => (
            <button
              key={c.id}
              onClick={() => toggleCurriculum(c.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-opacity border",
                hiddenCurriculums.has(c.id) ? "opacity-30" : "opacity-100"
              )}
              style={{ borderColor: c.color, color: c.color }}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: c.color }}
              />
              {c.name}
            </button>
          ))}
        </div>
      )}

      {/* Day columns */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-7 gap-2">
        {days.map((day) => {
          const dayEntries = filteredEntries.filter(
            (e) => format(new Date(e.date), "yyyy-MM-dd") === format(day, "yyyy-MM-dd")
          );
          const dayTotal = dayEntries.reduce((sum, e) => sum + e.minutes, 0);

          return (
            <div key={day.toISOString()} className="md:min-h-[200px]">
              <div className={cn(
                "text-center py-2 rounded-t-md text-xs font-mono",
                isToday(day) ? "bg-primary/10 text-primary font-bold" : "text-muted-foreground"
              )}>
                <div className="md:hidden inline mr-1">{format(day, "EEEE")}</div>
                <div className="hidden md:block">{format(day, "EEE")}</div>
                <div className={cn("text-lg inline md:block", isToday(day) && "text-primary")}>{format(day, "d")}</div>
              </div>

              <Card className="rounded-t-none min-h-[60px] md:min-h-[150px] p-2 space-y-1">
                {dayEntries.length === 0 ? (
                  <p className="text-xs md:text-[10px] text-muted-foreground text-center py-2 md:mt-8">—</p>
                ) : (
                  <TooltipProvider>
                    {dayEntries.map((entry) => (
                      <Tooltip key={entry.id}>
                        <TooltipTrigger asChild>
                          <div
                            className="rounded px-2 py-1.5 text-xs md:text-[10px] leading-tight cursor-default"
                            style={{
                              backgroundColor: entry.curriculumColor + "20",
                              borderLeft: `3px solid ${entry.curriculumColor}`,
                            }}
                          >
                            <div className="font-medium truncate" style={{ color: entry.curriculumColor }}>
                              {formatMinutesToHours(entry.minutes)}
                            </div>
                            <div className="text-muted-foreground truncate">
                              {entry.curriculumName}
                            </div>
                          </div>
                        </TooltipTrigger>
                        <TooltipContent>
                          <p className="font-medium">{entry.curriculumName}</p>
                          {entry.phaseName && <p className="text-xs">{entry.phaseName}</p>}
                          <p className="text-xs">{formatMinutesToHours(entry.minutes)}</p>
                          {entry.description && <p className="text-xs text-muted-foreground">{entry.description}</p>}
                        </TooltipContent>
                      </Tooltip>
                    ))}
                  </TooltipProvider>
                )}

                {dayTotal > 0 && (
                  <div className="text-[10px] text-muted-foreground text-center pt-1 border-t border-border mt-1">
                    {formatMinutesToHours(dayTotal)}
                  </div>
                )}
              </Card>
            </div>
          );
        })}
      </div>
    </div>
  );
}
