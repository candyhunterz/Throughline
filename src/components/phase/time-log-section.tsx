"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Clock, Plus, Trash2, X, ChevronDown, ChevronUp } from "lucide-react";
import { createTimeLog, deleteTimeLog } from "@/actions/timelog";
import { formatMinutesToHours } from "@/lib/utils";
import { format } from "date-fns";
import { toast } from "sonner";
import type { TimeLog } from "@/generated/prisma/client";

const QUICK_MINUTES = [15, 30, 45, 60, 90, 120];
const INITIAL_DISPLAY_COUNT = 5;

interface TimeLogSectionProps {
  timeLogs: TimeLog[];
  curriculumId: number;
  phaseId: number;
}

export function TimeLogSection({ timeLogs, curriculumId, phaseId }: TimeLogSectionProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [selectedMinutes, setSelectedMinutes] = useState("30");
  const [showAll, setShowAll] = useState(false);

  const totalMinutes = timeLogs.reduce((sum, log) => sum + log.minutes, 0);

  function handleSubmit(formData: FormData) {
    formData.set("minutes", selectedMinutes);
    formData.set("phaseId", phaseId.toString());
    if (!formData.get("date")) {
      formData.set("date", new Date().toISOString());
    }

    startTransition(async () => {
      try {
        await createTimeLog(curriculumId, formData);
        toast.success("Time logged");
        setIsAdding(false);
        setSelectedMinutes("30");
      } catch {
        toast.error("Failed to log time");
      }
    });
  }

  function handleDelete(logId: number) {
    startTransition(async () => {
      await deleteTimeLog(logId, curriculumId);
      toast.success("Entry deleted");
    });
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <h2 className="font-mono text-lg font-semibold">Time Logs</h2>
          <span className="text-sm text-muted-foreground">({formatMinutesToHours(totalMinutes)} total)</span>
        </div>
        {!isAdding && (
          <Button variant="ghost" size="sm" onClick={() => setIsAdding(true)}>
            <Plus className="mr-1 h-3 w-3" /> Log Time
          </Button>
        )}
      </div>

      {isAdding && (
        <Card className="p-4 mb-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-medium">New Entry</span>
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setIsAdding(false)} aria-label="Close new entry">
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>

          <form action={handleSubmit} className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="time-log-minutes" className="text-xs">Minutes</Label>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Quick minute choices">
                {QUICK_MINUTES.map((m) => (
                  <Button
                    key={m}
                    type="button"
                    variant={selectedMinutes === m.toString() ? "default" : "outline"}
                    size="sm"
                    aria-pressed={selectedMinutes === m.toString()}
                    onClick={() => setSelectedMinutes(m.toString())}
                  >
                    {m}m
                  </Button>
                ))}
              </div>
              <Input
                id="time-log-minutes"
                type="number"
                min={1}
                max={1440}
                value={selectedMinutes}
                onChange={(e) => setSelectedMinutes(e.target.value)}
                placeholder="Custom minutes"
                className="h-8"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="log-date" className="text-xs">Date</Label>
                <Input id="log-date" name="date" type="date" defaultValue={format(new Date(), "yyyy-MM-dd")} className="h-8 text-sm" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="log-desc" className="text-xs">Description</Label>
                <Input id="log-desc" name="description" placeholder="What did you do?" className="h-8 text-sm" />
              </div>
            </div>

            <div className="flex gap-2 justify-end">
              <Button type="button" variant="ghost" size="sm" onClick={() => setIsAdding(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={isPending}>
                {isPending ? "Logging..." : "Log Time"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {timeLogs.length === 0 ? (
        <p className="text-sm text-muted-foreground">No time logged yet.</p>
      ) : (
        <div className="space-y-1">
          {(showAll ? timeLogs : timeLogs.slice(0, INITIAL_DISPLAY_COUNT)).map((log) => (
            <div key={log.id} className="flex items-center gap-2 sm:gap-3 p-2 rounded-md hover:bg-accent/50 group text-sm flex-wrap sm:flex-nowrap">
              <Clock className="h-3.5 w-3.5 text-muted-foreground shrink-0 hidden sm:block" />
              <span className="font-mono text-primary font-medium shrink-0">{formatMinutesToHours(log.minutes)}</span>
              <span className="text-muted-foreground shrink-0">{format(new Date(log.date), "MMM d")}<span className="hidden sm:inline">{format(new Date(log.date), ", yyyy")}</span></span>
              {log.description && (
                <span className="text-muted-foreground truncate flex-1 min-w-0">— {log.description}</span>
              )}
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 sm:h-6 sm:w-6 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0 ml-auto"
                onClick={() => handleDelete(log.id)}
                disabled={isPending}
                aria-label="Delete this time entry"
              >
                <Trash2 className="h-3 w-3 text-destructive" aria-hidden="true" />
              </Button>
            </div>
          ))}
          {timeLogs.length > INITIAL_DISPLAY_COUNT && (
            <Button
              variant="ghost"
              size="sm"
              className="w-full text-muted-foreground hover:text-foreground mt-2"
              onClick={() => setShowAll(!showAll)}
            >
              {showAll ? (
                <>
                  <ChevronUp className="mr-1 h-3 w-3" />
                  Show less
                </>
              ) : (
                <>
                  <ChevronDown className="mr-1 h-3 w-3" />
                  View all {timeLogs.length} entries
                </>
              )}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
