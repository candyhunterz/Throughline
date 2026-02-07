export const CURRICULUM_STATUSES = ["active", "paused", "complete", "archived"] as const;
export type CurriculumStatus = (typeof CURRICULUM_STATUSES)[number];

export const PHASE_STATUSES = ["not_started", "in_progress", "complete"] as const;
export type PhaseStatus = (typeof PHASE_STATUSES)[number];

export const STATUS_COLORS: Record<string, string> = {
  active: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
  paused: "bg-amber-500/20 text-amber-400 border-amber-500/30",
  complete: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  archived: "bg-zinc-500/20 text-zinc-400 border-zinc-500/30",
  not_started: "bg-zinc-500/20 text-zinc-400 border-zinc-500/30",
  in_progress: "bg-amber-500/20 text-amber-400 border-amber-500/30",
};

export const STATUS_LABELS: Record<string, string> = {
  active: "Active",
  paused: "Paused",
  complete: "Complete",
  archived: "Archived",
  not_started: "Not Started",
  in_progress: "In Progress",
};
