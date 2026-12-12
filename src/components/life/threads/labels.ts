import {
  CONTRIBUTION_LABELS,
  EVENT_TYPE_LABELS,
  GOAL_STATUS_LABELS,
  OUTCOME_CATEGORY_LABELS,
  OUTCOME_STATUS_LABELS,
  REFLECTION_KIND_LABELS,
  THREAD_STATUS_LABELS,
  THREAD_TYPE_LABELS,
  type Visibility,
} from "@/lib/life/constants";

/** Plain explanations of who can see a record. */
export const VISIBILITY_HELP: Record<Visibility, { label: string; help: string }> = {
  standard: { label: "Standard", help: "Agents you have connected can read it." },
  sensitive: { label: "Sensitive", help: "Only agents you gave the sensitive permission can read it." },
  private: { label: "Private", help: "Only you. It is never shared with any agent." },
};

export const FIELD_LABELS: Record<string, string> = {
  title: "Title",
  description: "Description",
  type: "Type",
  status: "Status",
  statusNote: "Status note",
  motivation: "Motivation",
  significance: "Why it matters",
  desiredOutcomes: "Hoped-for outcomes",
  currentFocus: "Current focus",
  targetDate: "Target date",
  notes: "Notes",
  links: "Links",
  visibility: "Visibility",
  priority: "Priority",
  domainIds: "Domains",
  threadIds: "Threads",
  curriculumId: "Curriculum",
  confirmation: "Confirmation",
  kind: "Kind",
  successDescription: "What success looks like",
  targetValue: "Target",
  baselineValue: "Starting point",
  currentValue: "Current value",
  unit: "Unit",
  sortOrder: "Order",
  category: "Category",
  occurredAt: "Date",
  occurredEndAt: "End date",
  datePrecision: "Date precision",
  reflection: "Reflection",
  contribution: "Who did it",
  impactValue: "Impact",
  impactUnit: "Impact unit",
  impactKind: "Kind of impact",
  impactIsEstimate: "Impact is an estimate",
  impactIsProjected: "Impact is projected",
  eventType: "Event type",
  timeframe: "Timeframe",
  startDate: "Start date",
  endDate: "End date",
  location: "Location",
  people: "People",
  mediaLinks: "Media links",
  reviewedAt: "Reviewed",
  archived: "Archived",
  name: "Name",
  changeNote: "Note",
  color: "Colour",
  icon: "Icon",
};

export function fieldLabel(field: string) {
  if (FIELD_LABELS[field]) return FIELD_LABELS[field];
  const spaced = field.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
}

/** Labels for enum-like values, so a proposal reads "Resting" rather than "paused". */
export function valueLabel(field: string, value: string): string {
  const maps: Record<string, Record<string, string>> = {
    status: { ...OUTCOME_STATUS_LABELS, ...GOAL_STATUS_LABELS, ...THREAD_STATUS_LABELS },
    type: THREAD_TYPE_LABELS,
    category: OUTCOME_CATEGORY_LABELS,
    contribution: CONTRIBUTION_LABELS,
    eventType: EVENT_TYPE_LABELS,
    kind: { ...REFLECTION_KIND_LABELS, goal: "Goal", milestone: "Milestone" },
    visibility: Object.fromEntries(Object.entries(VISIBILITY_HELP).map(([key, entry]) => [key, entry.label])),
    timeframe: { historical: "Happened", planned: "Planned" },
  };
  return maps[field]?.[value] ?? value;
}

/** How an audit row reads in a thread's history. */
export function describeChange(action: string) {
  if (action.startsWith("status:")) {
    const status = action.slice(7);
    return `Status set to ${THREAD_STATUS_LABELS[status as keyof typeof THREAD_STATUS_LABELS] ?? GOAL_STATUS_LABELS[status as keyof typeof GOAL_STATUS_LABELS] ?? status}`;
  }
  const labels: Record<string, string> = {
    created: "Added",
    updated: "Edited",
    confirmed: "Confirmed",
    dismissed: "Dismissed",
    proposed: "Change proposed",
    archived: "Archived",
    observed: "Progress noted",
    reviewed: "Reviewed",
    superseded: "Replaced with your words",
    accepted: "Accepted",
    rejected: "Declined",
    verified: "Verified",
  };
  return labels[action] ?? action;
}
