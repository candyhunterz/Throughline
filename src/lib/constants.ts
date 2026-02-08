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

export const TOPIC_TAGS = [
  "video",
  "book",
  "hands-on",
  "certification",
  "free",
  "paid",
] as const;
export type TopicTag = (typeof TOPIC_TAGS)[number];

export const ACHIEVEMENT_TYPES = ["project", "certificate", "blog_post", "contribution", "other"] as const;
export type AchievementType = (typeof ACHIEVEMENT_TYPES)[number];

export const ACHIEVEMENT_TYPE_LABELS: Record<string, string> = {
  project: "Project",
  certificate: "Certificate",
  blog_post: "Blog Post",
  contribution: "Contribution",
  other: "Other",
};

export const ACHIEVEMENT_TYPE_ICONS: Record<string, string> = {
  project: "\u{1F6E0}\uFE0F",
  certificate: "\u{1F4DC}",
  blog_post: "\u270D\uFE0F",
  contribution: "\u{1F91D}",
  other: "\u2B50",
};

export const ACTIVITY_TYPES = ["topic_completed", "phase_completed", "achievement_earned"] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export const ACTIVITY_TYPE_LABELS: Record<string, string> = {
  topic_completed: "completed a topic",
  phase_completed: "completed a phase",
  achievement_earned: "earned an achievement",
};

export const TAG_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  video: { bg: "bg-blue-500/15", text: "text-blue-500", border: "border-blue-500/30" },
  book: { bg: "bg-amber-500/15", text: "text-amber-500", border: "border-amber-500/30" },
  "hands-on": { bg: "bg-emerald-500/15", text: "text-emerald-500", border: "border-emerald-500/30" },
  certification: { bg: "bg-purple-500/15", text: "text-purple-500", border: "border-purple-500/30" },
  free: { bg: "bg-green-500/15", text: "text-green-500", border: "border-green-500/30" },
  paid: { bg: "bg-rose-500/15", text: "text-rose-500", border: "border-rose-500/30" },
};
