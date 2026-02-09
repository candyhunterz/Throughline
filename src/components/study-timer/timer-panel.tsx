"use client";

import { Play, Pause, Square, RotateCcw, Clock, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useTimer } from "@/contexts/timer-context";

interface TimerPanelProps {
  curriculums: {
    id: number;
    name: string;
    icon: string | null;
    phases: { id: number; name: string; phaseNumber: number }[];
  }[];
  onClose: () => void;
}

function formatDisplay(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

const POMODORO_WORK_SECONDS = 25 * 60;
const POMODORO_BREAK_SECONDS = 5 * 60;

export function TimerPanel({ curriculums, onClose }: TimerPanelProps) {
  const {
    mode,
    isRunning,
    elapsedSeconds,
    pomodoroCount,
    pomodoroPhase,
    selectedCurriculumId,
    selectedPhaseId,
    start,
    pause,
    resume,
    reset,
    stop,
    setMode,
    setSelectedCurriculumId,
    setSelectedPhaseId,
  } = useTimer();

  const curriculum = curriculums.find(
    (c) => c.id.toString() === selectedCurriculumId
  );

  // For pomodoro, show remaining time instead of elapsed
  const displaySeconds =
    mode === "pomodoro"
      ? Math.max(
          0,
          (pomodoroPhase === "work"
            ? POMODORO_WORK_SECONDS
            : POMODORO_BREAK_SECONDS) - elapsedSeconds
        )
      : elapsedSeconds;

  const hasStarted = elapsedSeconds > 0 || isRunning;

  return (
    <div className="w-full max-w-[calc(100vw-2rem)] sm:w-72 rounded-xl border bg-background/95 backdrop-blur-sm shadow-xl animate-in slide-in-from-bottom-4 fade-in duration-200">
      {/* Mode Tabs */}
      <div className="flex border-b">
        <button
          onClick={() => setMode("stopwatch")}
          disabled={isRunning}
          className={cn(
            "flex-1 flex items-center justify-center gap-1.5 py-2.5 text-sm font-medium transition-colors",
            mode === "stopwatch"
              ? "border-b-2 border-primary text-primary"
              : "text-muted-foreground hover:text-foreground",
            isRunning && "cursor-not-allowed opacity-60"
          )}
        >
          <Clock className="h-3.5 w-3.5" />
          Stopwatch
        </button>
        <button
          onClick={() => setMode("pomodoro")}
          disabled={isRunning}
          className={cn(
            "flex-1 flex items-center justify-center gap-1.5 py-2.5 text-sm font-medium transition-colors",
            mode === "pomodoro"
              ? "border-b-2 border-primary text-primary"
              : "text-muted-foreground hover:text-foreground",
            isRunning && "cursor-not-allowed opacity-60"
          )}
        >
          <Timer className="h-3.5 w-3.5" />
          Pomodoro
        </button>
      </div>

      <div className="p-4 space-y-4">
        {/* Pomodoro Phase Indicator */}
        {mode === "pomodoro" && (
          <div className="flex items-center justify-center gap-2">
            <span
              className={cn(
                "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
                pomodoroPhase === "work"
                  ? "bg-primary/10 text-primary"
                  : "bg-green-500/10 text-green-600 dark:text-green-400"
              )}
            >
              {pomodoroPhase === "work" ? "Focus" : "Break"}
            </span>
            <span className="text-xs text-muted-foreground">
              Session {pomodoroCount + 1}
            </span>
          </div>
        )}

        {/* Time Display */}
        <div className="text-center">
          <p className="font-mono text-4xl font-bold tabular-nums tracking-tight">
            {formatDisplay(displaySeconds)}
          </p>
        </div>

        {/* Controls */}
        <div className="flex items-center justify-center gap-2">
          {!hasStarted ? (
            <Button onClick={start} size="sm" className="gap-1.5">
              <Play className="h-4 w-4" />
              Start
            </Button>
          ) : (
            <>
              {isRunning ? (
                <Button onClick={pause} variant="outline" size="sm" className="gap-1.5">
                  <Pause className="h-4 w-4" />
                  Pause
                </Button>
              ) : (
                <Button onClick={resume} size="sm" className="gap-1.5">
                  <Play className="h-4 w-4" />
                  Resume
                </Button>
              )}
              <Button onClick={reset} variant="outline" size="icon" className="h-8 w-8">
                <RotateCcw className="h-4 w-4" />
              </Button>
              <Button
                onClick={stop}
                variant="destructive"
                size="sm"
                className="gap-1.5"
              >
                <Square className="h-3.5 w-3.5" />
                Stop
              </Button>
            </>
          )}
        </div>

        {/* Curriculum / Phase Selectors */}
        <div className="space-y-2 border-t pt-3">
          <Select
            value={selectedCurriculumId}
            onValueChange={(v) => {
              setSelectedCurriculumId(v);
              setSelectedPhaseId("");
            }}
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Select curriculum" />
            </SelectTrigger>
            <SelectContent>
              {curriculums.map((c) => (
                <SelectItem key={c.id} value={c.id.toString()}>
                  {c.icon} {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {curriculum && curriculum.phases.length > 0 && (
            <Select value={selectedPhaseId} onValueChange={setSelectedPhaseId}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Select phase (optional)" />
              </SelectTrigger>
              <SelectContent>
                {curriculum.phases.map((p) => (
                  <SelectItem key={p.id} value={p.id.toString()}>
                    Phase {p.phaseNumber}: {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>
    </div>
  );
}
