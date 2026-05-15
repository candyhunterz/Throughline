export type CurriculumStatus = "active" | "paused" | "complete" | "archived";
export type PhaseStatus = "not_started" | "in_progress" | "complete";

export type ProgressStats = {
  phaseCount: number;
  completedPhaseCount: number;
  topicCount: number;
  completedTopicCount: number;
  totalLoggedMinutes: number;
  totalLoggedHours: number;
  estimatedHours: number | null;
  progressPercent: number;
};

