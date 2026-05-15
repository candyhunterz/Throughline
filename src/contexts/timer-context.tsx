"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  type ReactNode,
} from "react";

type TimerMode = "stopwatch" | "pomodoro";
type PomodoroPhase = "work" | "break";

interface TimerState {
  mode: TimerMode;
  isRunning: boolean;
  elapsedSeconds: number;
  pomodoroCount: number;
  pomodoroPhase: PomodoroPhase;
  selectedCurriculumId: string;
  selectedPhaseId: string;
}

interface TimerContextValue extends TimerState {
  start: () => void;
  pause: () => void;
  resume: () => void;
  reset: () => void;
  stop: () => void;
  setMode: (mode: TimerMode) => void;
  setSelectedCurriculumId: (id: string) => void;
  setSelectedPhaseId: (id: string) => void;
}

const POMODORO_WORK_SECONDS = 25 * 60;
const POMODORO_BREAK_SECONDS = 5 * 60;
const STORAGE_KEY = "throughline-timer";

interface PersistedTimerData {
  mode: TimerMode;
  startedAt: number | null;
  pausedElapsed: number;
  isRunning: boolean;
  pomodoroCount: number;
  pomodoroPhase: PomodoroPhase;
  selectedCurriculumId: string;
  selectedPhaseId: string;
}

const TimerContext = createContext<TimerContextValue | null>(null);

export function useTimer() {
  const ctx = useContext(TimerContext);
  if (!ctx) {
    throw new Error("useTimer must be used within a TimerProvider");
  }
  return ctx;
}

export function TimerProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<TimerMode>("stopwatch");
  const [isRunning, setIsRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [pomodoroCount, setPomodoroCount] = useState(0);
  const [pomodoroPhase, setPomodoroPhase] = useState<PomodoroPhase>("work");
  const [selectedCurriculumId, setSelectedCurriculumId] = useState("");
  const [selectedPhaseId, setSelectedPhaseId] = useState("");

  // Refs for interval-based tick calculation
  const startedAtRef = useRef<number | null>(null);
  const pausedElapsedRef = useRef(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const initializedRef = useRef(false);

  // Persist state to localStorage
  const persist = useCallback(() => {
    const data: PersistedTimerData = {
      mode,
      startedAt: startedAtRef.current,
      pausedElapsed: pausedElapsedRef.current,
      isRunning,
      pomodoroCount,
      pomodoroPhase,
      selectedCurriculumId,
      selectedPhaseId,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // localStorage unavailable
    }
  }, [mode, isRunning, pomodoroCount, pomodoroPhase, selectedCurriculumId, selectedPhaseId]);

  // Restore from localStorage on mount
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data: PersistedTimerData = JSON.parse(raw);

      // Restore persisted client-only timer state after mount.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setModeState(data.mode);
      setPomodoroCount(data.pomodoroCount);
      setPomodoroPhase(data.pomodoroPhase);
      setSelectedCurriculumId(data.selectedCurriculumId || "");
      setSelectedPhaseId(data.selectedPhaseId || "");
      pausedElapsedRef.current = data.pausedElapsed;

      if (data.isRunning && data.startedAt) {
        // Recover running timer: calculate elapsed since startedAt
        startedAtRef.current = data.startedAt;
        const nowElapsed = Math.floor((Date.now() - data.startedAt) / 1000) + data.pausedElapsed;
        setElapsedSeconds(nowElapsed);
        setIsRunning(true);
      } else {
        setElapsedSeconds(data.pausedElapsed);
        setIsRunning(false);
      }
    } catch {
      // Corrupted data, ignore
    }
  }, []);

  // Persist whenever relevant state changes
  useEffect(() => {
    if (initializedRef.current) {
      persist();
    }
  }, [persist]);

  // Tick interval: runs when isRunning is true
  useEffect(() => {
    if (isRunning) {
      if (!startedAtRef.current) {
        startedAtRef.current = Date.now();
      }

      intervalRef.current = setInterval(() => {
        const now = Date.now();
        const elapsed = Math.floor((now - startedAtRef.current!) / 1000) + pausedElapsedRef.current;
        setElapsedSeconds(elapsed);
      }, 250); // Update 4x/sec for smooth display

      return () => {
        if (intervalRef.current) clearInterval(intervalRef.current);
      };
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }
  }, [isRunning]);

  // Pomodoro phase transitions
  useEffect(() => {
    if (mode !== "pomodoro" || !isRunning) return;

    const limit = pomodoroPhase === "work" ? POMODORO_WORK_SECONDS : POMODORO_BREAK_SECONDS;

    if (elapsedSeconds >= limit) {
      // Transition to next phase
      if (pomodoroPhase === "work") {
        // Pomodoro transitions are driven by elapsed time crossing the phase limit.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setPomodoroPhase("break");
        setPomodoroCount((c) => c + 1);
      } else {
        setPomodoroPhase("work");
      }
      // Reset elapsed for new phase
      pausedElapsedRef.current = 0;
      startedAtRef.current = Date.now();
      setElapsedSeconds(0);
      persist();
    }
  }, [elapsedSeconds, mode, pomodoroPhase, isRunning, persist]);

  const start = useCallback(() => {
    pausedElapsedRef.current = 0;
    startedAtRef.current = Date.now();
    setElapsedSeconds(0);
    setPomodoroCount(0);
    setPomodoroPhase("work");
    setIsRunning(true);
  }, []);

  const pause = useCallback(() => {
    // Freeze the elapsed time
    if (startedAtRef.current) {
      pausedElapsedRef.current += Math.floor((Date.now() - startedAtRef.current) / 1000);
    }
    startedAtRef.current = null;
    setElapsedSeconds(pausedElapsedRef.current);
    setIsRunning(false);
  }, []);

  const resume = useCallback(() => {
    startedAtRef.current = Date.now();
    setIsRunning(true);
  }, []);

  const reset = useCallback(() => {
    pausedElapsedRef.current = 0;
    startedAtRef.current = null;
    setElapsedSeconds(0);
    setPomodoroCount(0);
    setPomodoroPhase("work");
    setIsRunning(false);
  }, []);

  const stop = useCallback(() => {
    // Capture final elapsed before resetting
    let finalElapsed = elapsedSeconds;
    if (isRunning && startedAtRef.current) {
      finalElapsed = Math.floor((Date.now() - startedAtRef.current) / 1000) + pausedElapsedRef.current;
    }

    // In pomodoro mode, calculate total elapsed across all completed cycles
    let totalElapsed = finalElapsed;
    if (mode === "pomodoro") {
      const completedWorkSeconds = pomodoroCount * POMODORO_WORK_SECONDS;
      // Only count work time for logging purposes
      totalElapsed = completedWorkSeconds + (pomodoroPhase === "work" ? finalElapsed : 0);
    }

    // Dispatch custom event for the log dialog
    window.dispatchEvent(
      new CustomEvent("timer-stopped", {
        detail: {
          elapsedSeconds: totalElapsed,
          curriculumId: selectedCurriculumId,
          phaseId: selectedPhaseId,
        },
      })
    );

    // Reset state
    pausedElapsedRef.current = 0;
    startedAtRef.current = null;
    setElapsedSeconds(0);
    setPomodoroCount(0);
    setPomodoroPhase("work");
    setIsRunning(false);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }, [elapsedSeconds, isRunning, mode, pomodoroCount, pomodoroPhase, selectedCurriculumId, selectedPhaseId]);

  const setMode = useCallback((newMode: TimerMode) => {
    // Only allow mode change when not running
    if (!isRunning) {
      setModeState(newMode);
      pausedElapsedRef.current = 0;
      startedAtRef.current = null;
      setElapsedSeconds(0);
      setPomodoroCount(0);
      setPomodoroPhase("work");
    }
  }, [isRunning]);

  return (
    <TimerContext.Provider
      value={{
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
      }}
    >
      {children}
    </TimerContext.Provider>
  );
}
