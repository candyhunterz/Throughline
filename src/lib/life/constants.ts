/**
 * Vocabulary for life continuity. Every value here is a suggestion the user can live
 * without: nothing is required, and no value implies success or failure.
 */

export const VISIBILITIES = ["standard", "sensitive", "private"] as const;
export type Visibility = (typeof VISIBILITIES)[number];
export const VISIBILITY_LABELS: Record<Visibility, string> = {
  standard: "Shared with authorized agents",
  sensitive: "Sensitive: only agents with the sensitive scope",
  private: "Private: only you",
};

export const THREAD_TYPES = [
  "project",
  "goal",
  "learning",
  "interest",
  "practice",
  "transition",
  "open_ended",
] as const;
export type ThreadType = (typeof THREAD_TYPES)[number];
export const THREAD_TYPE_LABELS: Record<ThreadType, string> = {
  project: "Project",
  goal: "Goal",
  learning: "Learning",
  interest: "Interest",
  practice: "Ongoing practice",
  transition: "Life transition",
  open_ended: "Open-ended pursuit",
};

export const THREAD_STATUSES = ["exploring", "active", "ongoing", "paused", "completed", "archived"] as const;
export type ThreadStatus = (typeof THREAD_STATUSES)[number];
export const THREAD_STATUS_LABELS: Record<ThreadStatus, string> = {
  exploring: "Exploring",
  active: "Active",
  ongoing: "Ongoing",
  paused: "Resting",
  completed: "Completed",
  archived: "Archived",
};
/** Statuses that describe something currently part of the user's life. */
export const CURRENT_THREAD_STATUSES: ThreadStatus[] = ["exploring", "active", "ongoing"];

export const CONFIRMATION_STATES = ["confirmed", "proposed", "dismissed"] as const;
export type ConfirmationState = (typeof CONFIRMATION_STATES)[number];

export const GOAL_KINDS = ["goal", "milestone"] as const;
export type GoalKind = (typeof GOAL_KINDS)[number];

/** There is deliberately no "failed" state. Letting go is a valid outcome. */
export const GOAL_STATUSES = ["open", "achieved", "revised", "paused", "let_go"] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];
export const GOAL_STATUS_LABELS: Record<GoalStatus, string> = {
  open: "Open",
  achieved: "Achieved",
  revised: "Revised",
  paused: "Resting",
  let_go: "Let go",
};

export const OUTCOME_CATEGORIES = [
  "creative_work",
  "software",
  "skill",
  "professional",
  "financial",
  "personal_milestone",
  "experience",
  "capability",
  "decision",
  "time_reclaimed",
  "problem_solved",
] as const;
export type OutcomeCategory = (typeof OUTCOME_CATEGORIES)[number];
export const OUTCOME_CATEGORY_LABELS: Record<OutcomeCategory, string> = {
  creative_work: "Creative work",
  software: "Software & technical assets",
  skill: "Demonstrated skill",
  professional: "Professional achievement",
  financial: "Financial milestone",
  personal_milestone: "Personal milestone",
  experience: "Meaningful experience",
  capability: "Improved capability",
  decision: "Decision reached",
  time_reclaimed: "Time reclaimed",
  problem_solved: "Problem solved",
};

/**
 * planned   – intended, has not happened
 * reported  – claimed (often by an agent), not yet confirmed by the human
 * confirmed – the human says it happened
 * verified  – confirmed by the human and backed by evidence
 * dismissed – the human said it did not happen or is not worth keeping
 */
export const OUTCOME_STATUSES = ["planned", "reported", "confirmed", "verified", "dismissed"] as const;
export type OutcomeStatus = (typeof OUTCOME_STATUSES)[number];
export const OUTCOME_STATUS_LABELS: Record<OutcomeStatus, string> = {
  planned: "Planned",
  reported: "Reported, awaiting you",
  confirmed: "Confirmed",
  verified: "Verified",
  dismissed: "Dismissed",
};
export const ACCOMPLISHED_OUTCOME_STATUSES: OutcomeStatus[] = ["confirmed", "verified"];

/**
 * "unknown" is what an agent's report gets when it does not say who did the work, so an
 * agent never guesses the person's share. An outcome the person records themselves
 * defaults to "human".
 */
export const CONTRIBUTIONS = ["human", "collaborative", "ai_assisted", "ai", "unknown"] as const;
export type Contribution = (typeof CONTRIBUTIONS)[number];
export const CONTRIBUTION_LABELS: Record<Contribution, string> = {
  human: "You",
  collaborative: "You and AI together",
  ai_assisted: "AI-assisted",
  ai: "Mostly AI",
  unknown: "Not recorded",
};

/** Kinds of measurable impact an outcome can carry (spec section 8). */
export const IMPACT_KINDS = [
  "project_delivered",
  "reusable_asset",
  "skill_acquired",
  "workflow_automated",
  "recurring_time_saved",
  "opportunity_created",
  "revenue_earned",
  "ip_produced",
  "other",
] as const;
export type ImpactKind = (typeof IMPACT_KINDS)[number];
export const IMPACT_KIND_LABELS: Record<ImpactKind, string> = {
  project_delivered: "Projects delivered",
  reusable_asset: "Reusable assets created",
  skill_acquired: "Skills acquired",
  workflow_automated: "Workflows automated",
  recurring_time_saved: "Recurring time savings",
  opportunity_created: "Professional opportunities created",
  revenue_earned: "Revenue actually earned",
  ip_produced: "Intellectual property produced",
  other: "Other",
};

export const DATE_PRECISIONS = ["day", "month", "year", "approximate"] as const;
export type DatePrecision = (typeof DATE_PRECISIONS)[number];

export const EVIDENCE_KINDS = [
  "github_commit",
  "github_release",
  "document",
  "photo",
  "url",
  "benchmark",
  "user_confirmation",
  "other",
] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];
export const EVIDENCE_KIND_LABELS: Record<EvidenceKind, string> = {
  github_commit: "GitHub commit",
  github_release: "GitHub release",
  document: "Document",
  photo: "Photograph",
  url: "Link",
  benchmark: "Benchmark result",
  user_confirmation: "Your confirmation",
  other: "Other",
};

export const ACTIVITY_CLASSIFICATIONS = [
  "production",
  "optimization",
  "exploration",
  "enjoyment",
  "unclassified",
] as const;
export type ActivityClassification = (typeof ACTIVITY_CLASSIFICATIONS)[number];
export const ACTIVITY_CLASSIFICATION_LABELS: Record<ActivityClassification, string> = {
  production: "Production",
  optimization: "Optimization",
  exploration: "Exploration",
  enjoyment: "Personal enjoyment",
  unclassified: "Unclassified",
};
export const ACTIVITY_CLASSIFICATION_DESCRIPTIONS: Record<ActivityClassification, string> = {
  production: "Directly produces something meaningful: software, assets, solved problems, important admin.",
  optimization: "Improves existing workflows, automations, tools and agent setups.",
  exploration: "Research, model experiments, benchmarking and intellectual investigation.",
  enjoyment: "Entertainment and recreational curiosity. Never counted toward any allocation.",
  unclassified: "Could not be reliably categorized.",
};

export const INVOLVEMENT_LEVELS = ["unknown", "none", "light", "substantial", "primary"] as const;
export type InvolvementLevel = (typeof INVOLVEMENT_LEVELS)[number];
export const INVOLVEMENT_LABELS: Record<InvolvementLevel, string> = {
  unknown: "Unknown",
  none: "None",
  light: "Light",
  substantial: "Substantial",
  primary: "Primary",
};

export const EVENT_TYPES = [
  "travel",
  "relationship",
  "move",
  "career",
  "discovery",
  "first",
  "purchase",
  "memory",
  "transition",
  "other",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  travel: "Travel",
  relationship: "Relationships",
  move: "Moving",
  career: "Career change",
  discovery: "Discovery",
  first: "A first",
  purchase: "Major purchase",
  memory: "Memory",
  transition: "Life transition",
  other: "Other",
};

export const EVENT_TIMEFRAMES = ["historical", "planned"] as const;
export type EventTimeframe = (typeof EVENT_TIMEFRAMES)[number];

export const REFLECTION_KINDS = [
  "observation",
  "motivation",
  "new_interest",
  "lesson",
  "decision",
  "values",
  "pause_reason",
  "retrospective",
] as const;
export type ReflectionKind = (typeof REFLECTION_KINDS)[number];
export const REFLECTION_KIND_LABELS: Record<ReflectionKind, string> = {
  observation: "Observation",
  motivation: "Change in motivation",
  new_interest: "New interest",
  lesson: "Lesson learned",
  decision: "Decision",
  values: "Changing values",
  pause_reason: "Why I paused or let go",
  retrospective: "Retrospective",
};

export const REFLECTION_STATUSES = ["active", "dismissed", "superseded"] as const;
export type ReflectionStatus = (typeof REFLECTION_STATUSES)[number];

export const REVIEW_PERIODS = ["weekly", "monthly", "annual"] as const;
export type ReviewPeriod = (typeof REVIEW_PERIODS)[number];

export const ANNUAL_REVIEW_PROMPTS = [
  { key: "created", label: "What did I create?" },
  { key: "learned", label: "What did I learn?" },
  { key: "experienced", label: "What did I experience?" },
  { key: "changed", label: "What changed in my life?" },
  { key: "becameImportant", label: "What became important to me?" },
  { key: "stoppedBeingImportant", label: "What stopped being important?" },
  { key: "proudOf", label: "What am I proud of?" },
  { key: "carryForward", label: "What would I like to carry forward?" },
] as const;

export const STARTER_DOMAINS = [
  { name: "Career & professional development", color: "#0ea5e9", icon: "💼" },
  { name: "Creative & technical projects", color: "#a855f7", icon: "🛠️" },
  { name: "Relationships & family", color: "#f43f5e", icon: "🫶" },
  { name: "Financial security & home", color: "#f59e0b", icon: "🏡" },
  { name: "Health & fitness", color: "#22c55e", icon: "🌿" },
  { name: "Learning & personal growth", color: "#14b8a6", icon: "📚" },
  { name: "Experiences & travel", color: "#6366f1", icon: "🧭" },
  { name: "Hobbies & recreation", color: "#ec4899", icon: "🎨" },
] as const;

export const DEFAULT_ALLOCATION = { production: 70, optimization: 20, exploration: 10 } as const;

export const ENTITY_TYPES = [
  "domain",
  "thread",
  "goal",
  "outcome",
  "evidence",
  "activity",
  "event",
  "reflection",
  "review",
  "proposal",
  "settings",
] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];
