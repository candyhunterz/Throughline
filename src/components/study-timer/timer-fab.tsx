"use client";

import { useState, useEffect, useCallback } from "react";
import { Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useTimer } from "@/contexts/timer-context";
import { TimerPanel } from "./timer-panel";
import { TimerLogDialog } from "./timer-log-dialog";
import { getTimerCurriculums } from "@/actions/search";

type TimerCurriculum = {
  id: number;
  name: string;
  icon: string | null;
  phases: { id: number; name: string; phaseNumber: number }[];
};

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function TimerFab() {
  const {
    isRunning,
    elapsedSeconds,
    setSelectedCurriculumId,
    setSelectedPhaseId,
    start,
  } = useTimer();
  const [panelOpen, setPanelOpen] = useState(false);
  const [logDialogOpen, setLogDialogOpen] = useState(false);
  const [logMinutes, setLogMinutes] = useState(0);
  const [curriculums, setCurriculums] = useState<TimerCurriculum[]>([]);


  // Fetch curriculums when panel opens
  useEffect(() => {
    if (panelOpen && curriculums.length === 0) {
      getTimerCurriculums().then(setCurriculums).catch(() => {});
    }
  }, [panelOpen, curriculums.length]);

  // Also fetch when log dialog opens
  useEffect(() => {
    if (logDialogOpen && curriculums.length === 0) {
      getTimerCurriculums().then(setCurriculums).catch(() => {});
    }
  }, [logDialogOpen, curriculums.length]);

  const handleTimerStopped = useCallback((e: Event) => {
    const detail = (e as CustomEvent).detail;
    const mins = Math.max(1, Math.round(detail.elapsedSeconds / 60));
    setLogMinutes(mins);
    setPanelOpen(false);
    setLogDialogOpen(true);
  }, []);

  useEffect(() => {
    window.addEventListener("timer-stopped", handleTimerStopped);
    return () => window.removeEventListener("timer-stopped", handleTimerStopped);
  }, [handleTimerStopped]);

  // Handle timer-start-request from NextUpCard
  const handleStartRequest = useCallback((e: Event) => {
    const detail = (e as CustomEvent).detail;
    const currId = detail.curriculumId as string;
    const phId = detail.phaseId as string;

    // If timer is already running, just open panel
    if (isRunning) {
      setPanelOpen(true);
      return;
    }

    // Set curriculum/phase, then start
    setSelectedCurriculumId(currId);
    setSelectedPhaseId(phId);
    start();
    setPanelOpen(true);

    // Fetch curriculums if not loaded (so panel shows them)
    if (curriculums.length === 0) {
      getTimerCurriculums().then(setCurriculums).catch(() => {});
    }
  }, [isRunning, setSelectedCurriculumId, setSelectedPhaseId, start, curriculums.length]);

  useEffect(() => {
    window.addEventListener("timer-start-request", handleStartRequest);
    return () => window.removeEventListener("timer-start-request", handleStartRequest);
  }, [handleStartRequest]);

  return (
    <>
      {panelOpen && (
        <div className="fixed bottom-20 right-4 z-50 sm:right-6">
          <TimerPanel
            curriculums={curriculums}
            onClose={() => setPanelOpen(false)}
          />
        </div>
      )}

      <Button
        onClick={() => setPanelOpen((prev) => !prev)}
        className={cn(
          "fixed bottom-4 right-4 z-50 h-14 rounded-full shadow-lg sm:right-6",
          "transition-all duration-200 hover:scale-105",
          isRunning
            ? "w-auto gap-2 px-4 bg-primary text-primary-foreground"
            : "w-14 p-0"
        )}
        size="icon"
        aria-label={panelOpen ? "Close timer" : "Open timer"}
      >
        {isRunning ? (
          <>
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary-foreground/75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-primary-foreground" />
            </span>
            <span className="font-mono text-sm font-medium tabular-nums">
              {formatTime(elapsedSeconds)}
            </span>
          </>
        ) : (
          <Timer className="h-5 w-5" />
        )}
      </Button>

      <TimerLogDialog
        open={logDialogOpen}
        onOpenChange={setLogDialogOpen}
        defaultMinutes={logMinutes}
        curriculums={curriculums}
        onLogged={() => {
          setLogDialogOpen(false);
        }}
      />
    </>
  );
}
