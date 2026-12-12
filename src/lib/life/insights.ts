/**
 * Structured, descriptive summaries for people and agents: what happened, what moved,
 * what rested. Never scores, streaks or judgements. A quiet period is reported as quiet.
 */
import { prisma } from "@/lib/prisma";
import { validationError } from "@/lib/api/errors";
import type { LifeActor } from "@/lib/life/actor";
import { isHuman, readableVisibilities } from "@/lib/life/actor";
import {
  ACCOMPLISHED_OUTCOME_STATUSES,
  ACTIVITY_CLASSIFICATIONS,
  ANNUAL_REVIEW_PROMPTS,
  CURRENT_THREAD_STATUSES,
  type ActivityClassification,
} from "@/lib/life/constants";
import {
  assertThreadVisible,
  getLifeSettings,
  isPlannedEvent,
  pastEventWhere,
  plannedEventWhere,
  visibleLinks,
  visibleThreadId,
} from "@/lib/life/common";
import type { Prisma } from "@/generated/prisma/client";
import { daysAgo, periodBounds, type Period } from "@/lib/life/time";

type Range = { start: Date; end: Date };

/* ------------------------------------------------------------- AI usage */

type ActivityEffort = {
  classification: string;
  humanMinutes: number | null;
  humanMinutesEstimate: boolean;
  aiRuntimeMinutes: number | null;
  agentCount: number | null;
  tokenCount: number | null;
  aiInvolvement: string;
};

const ALLOCATED = ["production", "optimization", "exploration"] as const;

function sumKnown(values: (number | null)[]) {
  const known = values.filter((value): value is number => value !== null);
  return { total: known.length ? known.reduce((sum, value) => sum + value, 0) : null, known: known.length, unknown: values.length - known.length };
}

/**
 * Describes AI-assisted effort. Human minutes, AI runtime, parallel agents and tokens are
 * reported separately and never added together; a missing value stays unknown (null)
 * rather than becoming zero.
 */
export function describeAiEffort(
  activities: ActivityEffort[],
  allocation: { enabled: boolean; production: number | null; optimization: number | null; exploration: number | null },
) {
  const byClassification = Object.fromEntries(
    ACTIVITY_CLASSIFICATIONS.map((classification) => {
      const rows = activities.filter((activity) => activity.classification === classification);
      const human = sumKnown(rows.map((row) => row.humanMinutes));
      return [
        classification,
        {
          activities: rows.length,
          humanMinutes: human.total,
          humanMinutesUnknownCount: human.unknown,
          humanMinutesEstimatedCount: rows.filter((row) => row.humanMinutes !== null && row.humanMinutesEstimate).length,
          aiRuntimeMinutes: sumKnown(rows.map((row) => row.aiRuntimeMinutes)).total,
          agentRuns: sumKnown(rows.map((row) => row.agentCount)).total,
          tokens: sumKnown(rows.map((row) => row.tokenCount)).total,
        },
      ];
    }),
  ) as Record<ActivityClassification, {
    activities: number;
    humanMinutes: number | null;
    humanMinutesUnknownCount: number;
    humanMinutesEstimatedCount: number;
    aiRuntimeMinutes: number | null;
    agentRuns: number | null;
    tokens: number | null;
  }>;

  const allocatedCount = ALLOCATED.reduce((sum, key) => sum + byClassification[key].activities, 0);
  const minuteTotals = ALLOCATED.map((key) => byClassification[key].humanMinutes);
  const allMinutesKnown = ALLOCATED.every((key) => byClassification[key].humanMinutesUnknownCount === 0);
  const minutesTotal = minuteTotals.reduce<number>((sum, value) => sum + (value ?? 0), 0);

  const actual = {
    basis: "activities" as const,
    byActivityCount:
      allocatedCount === 0
        ? null
        : Object.fromEntries(
            ALLOCATED.map((key) => [key, Math.round((byClassification[key].activities / allocatedCount) * 100)]),
          ),
    /** Only when every classified activity has a human-minutes value; otherwise null. */
    byHumanMinutes:
      allocatedCount === 0 || !allMinutesKnown || minutesTotal === 0
        ? null
        : Object.fromEntries(
            ALLOCATED.map((key) => [key, Math.round(((byClassification[key].humanMinutes ?? 0) / minutesTotal) * 100)]),
          ),
  };

  return {
    byClassification,
    allocation:
      allocation.enabled && allocation.production !== null && allocation.optimization !== null && allocation.exploration !== null
      ? {
          described: { production: allocation.production, optimization: allocation.optimization, exploration: allocation.exploration },
          actual,
          excluded: { enjoyment: byClassification.enjoyment.activities, unclassified: byClassification.unclassified.activities },
          note: "Your allocation describes a preference. Enjoyment is excluded and nothing here is a score.",
        }
      : null,
    notes: [
      "Human minutes, AI runtime, agent runs and tokens are separate measures and are never added together.",
      "A blank value means unknown, not zero.",
    ],
  };
}

export async function getAiUsage(actor: LifeActor, range: Range) {
  const settings = await getLifeSettings(actor.userId);
  const visible = { in: readableVisibilities(actor) };
  const [activities, outcomes] = await Promise.all([
    prisma.lifeActivity.findMany({
      where: {
        userId: actor.userId,
        visibility: visible,
        occurredAt: { gte: range.start, lt: range.end },
        OR: [{ aiInvolvement: { notIn: ["none"] } }, { classification: { not: "unclassified" } }],
      },
      select: {
        classification: true,
        humanMinutes: true,
        humanMinutesEstimate: true,
        aiRuntimeMinutes: true,
        agentCount: true,
        tokenCount: true,
        aiInvolvement: true,
      },
    }),
    prisma.lifeOutcome.findMany({
      where: {
        userId: actor.userId,
        visibility: visible,
        occurredAt: { gte: range.start, lt: range.end },
        contribution: { in: ["collaborative", "ai_assisted", "ai"] },
        status: { not: "dismissed" },
      },
      select: {
        id: true,
        title: true,
        status: true,
        contribution: true,
        impactKind: true,
        impactValue: true,
        impactUnit: true,
        impactIsEstimate: true,
        impactIsProjected: true,
      },
    }),
  ]);

  type ImpactGroup = { kind: string; unit: string | null; actual: number | null; projected: number | null; estimated: boolean; outcomes: number };
  const impact = new Map<string, ImpactGroup>();
  for (const outcome of outcomes) {
    if (!outcome.impactKind) continue;
    const key = `${outcome.impactKind}|${outcome.impactUnit ?? ""}`;
    const group = impact.get(key) ?? { kind: outcome.impactKind, unit: outcome.impactUnit, actual: null, projected: null, estimated: false, outcomes: 0 };
    group.outcomes += 1;
    if (outcome.impactValue !== null) {
      if (outcome.impactIsProjected) group.projected = (group.projected ?? 0) + outcome.impactValue;
      else group.actual = (group.actual ?? 0) + outcome.impactValue;
    }
    group.estimated ||= outcome.impactIsEstimate;
    impact.set(key, group);
  }

  return {
    enabled: settings.aiUsageEnabled,
    range,
    timeZone: settings.timeZone,
    ...describeAiEffort(activities, {
      enabled: settings.allocationEnabled,
      production: settings.allocationProduction,
      optimization: settings.allocationOptimization,
      exploration: settings.allocationExploration,
    }),
    outcomes: {
      total: outcomes.length,
      confirmed: outcomes.filter((outcome) => ACCOMPLISHED_OUTCOME_STATUSES.includes(outcome.status as "confirmed")).length,
      reported: outcomes.filter((outcome) => outcome.status === "reported").length,
      planned: outcomes.filter((outcome) => outcome.status === "planned").length,
      impact: [...impact.values()],
    },
  };
}

/* ------------------------------------------------------------ summaries */

/** Each list in a summary holds at most this many items; `totals` has the full counts. */
export const SUMMARY_LIST_LIMIT = 200;
/** Annual summaries quote reflections up to this many characters. */
export const REFLECTION_EXCERPT_LENGTH = 500;

/** Ids of threads, and of goals on them, that this actor may not see (none for the person). */
async function hiddenIds(actor: LifeActor) {
  if (isHuman(actor)) return { threadIds: [] as string[], goalIds: [] as string[] };
  const visible = readableVisibilities(actor);
  const [threads, goals] = await Promise.all([
    prisma.lifeThread.findMany({ where: { userId: actor.userId, visibility: { notIn: visible } }, select: { id: true } }),
    prisma.lifeGoal.findMany({
      where: { userId: actor.userId, OR: [{ thread: { visibility: { notIn: visible } } }, { confirmation: "dismissed" }] },
      select: { id: true },
    }),
  ]);
  return { threadIds: threads.map((row) => row.id), goalIds: goals.map((row) => row.id) };
}

/** First characters of each reflection body, without reading whole bodies into memory. */
async function reflectionExcerpts(userId: string, ids: string[]) {
  if (!ids.length) return new Map<string, { excerpt: string; length: number }>();
  const rows = await prisma.$queryRaw<{ id: string; excerpt: string; length: number }[]>`
    SELECT "id", left("body", ${REFLECTION_EXCERPT_LENGTH}) AS "excerpt", char_length("body")::int AS "length"
    FROM "LifeReflection"
    WHERE "userId" = ${userId} AND "id" = ANY(${ids}::text[])`;
  return new Map(rows.map((row) => [row.id, { excerpt: row.excerpt, length: Number(row.length) }]));
}

async function periodFacts(actor: LifeActor, range: Range, options: { excerpts: boolean }) {
  const visible = { in: readableVisibilities(actor) };
  const within = { gte: range.start, lt: range.end };
  const now = new Date();
  const userId = actor.userId;
  const take = SUMMARY_LIST_LIMIT;
  const links = visibleLinks(actor);
  const hidden = await hiddenIds(actor);

  const outcomeWhere = { userId, visibility: visible, occurredAt: within } satisfies Prisma.LifeOutcomeWhereInput;
  const outcomeSelect = {
    id: true,
    title: true,
    category: true,
    status: true,
    contribution: true,
    occurredAt: true,
    significance: true,
    threads: links.threads,
    domains: links.domains,
  } satisfies Prisma.LifeOutcomeSelect;
  const outcomesWith = (status: Prisma.LifeOutcomeWhereInput["status"]) =>
    prisma.lifeOutcome.findMany({
      where: { ...outcomeWhere, status },
      orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
      take,
      select: outcomeSelect,
    });
  const activityWhere = { userId, visibility: visible, occurredAt: within } satisfies Prisma.LifeActivityWhereInput;
  const eventWhere = { userId, visibility: visible, startDate: within, confirmation: { not: "dismissed" } };
  const eventSelect = { id: true, title: true, eventType: true, timeframe: true, startDate: true, datePrecision: true, confirmation: true };
  const eventsWhere = (extra: Prisma.LifeEventWhereInput) => ({ AND: [eventWhere, extra] });
  const reflectionWhere = { userId, visibility: visible, createdAt: within, status: "active" } satisfies Prisma.LifeReflectionWhereInput;
  const reflectionsBy = (authorType: string) =>
    prisma.lifeReflection.findMany({
      where: { ...reflectionWhere, authorType },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take,
      select: {
        id: true,
        ...(options.excerpts ? {} : { body: true }),
        kind: true,
        authorType: true,
        important: true,
        threadId: true,
        thread: { select: { visibility: true } },
        createdAt: true,
      },
    });
  const goalChangeWhere = {
    userId,
    entityType: "goal",
    createdAt: within,
    action: { startsWith: "status:" },
    ...(hidden.goalIds.length ? { entityId: { notIn: hidden.goalIds } } : {}),
  } satisfies Prisma.LifeChangeWhereInput;
  const threadChangeWhere = {
    userId,
    entityType: "thread",
    createdAt: within,
    action: { startsWith: "status:" },
    ...(hidden.threadIds.length ? { entityId: { notIn: hidden.threadIds } } : {}),
  } satisfies Prisma.LifeChangeWhereInput;
  const startedWhere = { userId, visibility: visible, createdAt: within, confirmation: { not: "dismissed" } } satisfies Prisma.LifeThreadWhereInput;
  const touchedWhere = {
    userId,
    visibility: visible,
    OR: [
      { outcomes: { some: { outcome: { ...outcomeWhere, status: { not: "dismissed" } } } } },
      { activities: { some: { activity: activityWhere } } },
      { reflections: { some: reflectionWhere } },
    ],
  } satisfies Prisma.LifeThreadWhereInput;
  const reviewWhere = { userId, visibility: visible, periodStart: { lt: range.end }, periodEnd: { gt: range.start } };

  const [
    accomplished,
    reported,
    planned,
    outcomeCounts,
    activityCount,
    activityMinutes,
    activityEstimated,
    activityClasses,
    happened,
    plannedEvents,
    happenedCount,
    plannedEventCount,
    yours,
    agentInterpretations,
    yoursCount,
    agentCount,
    goalChanges,
    goalChangeCount,
    statusChanges,
    statusChangeCount,
    started,
    startedCount,
    touched,
    touchedCount,
    timeLogs,
    curriculumsTouched,
    topics,
    reviews,
    reviewCount,
  ] = await Promise.all([
    outcomesWith({ in: ACCOMPLISHED_OUTCOME_STATUSES }),
    outcomesWith("reported"),
    outcomesWith("planned"),
    prisma.lifeOutcome.groupBy({ by: ["status"], where: { ...outcomeWhere, status: { not: "dismissed" } }, _count: { _all: true } }),
    prisma.lifeActivity.count({ where: activityWhere }),
    prisma.lifeActivity.aggregate({ where: activityWhere, _sum: { humanMinutes: true }, _count: { humanMinutes: true } }),
    prisma.lifeActivity.count({ where: { ...activityWhere, humanMinutes: { not: null }, humanMinutesEstimate: true } }),
    prisma.lifeActivity.groupBy({ by: ["classification"], where: activityWhere, _count: { _all: true } }),
    prisma.lifeEvent.findMany({ where: eventsWhere(pastEventWhere(now)), orderBy: [{ startDate: "asc" }, { id: "asc" }], take, select: eventSelect }),
    prisma.lifeEvent.findMany({ where: eventsWhere(plannedEventWhere(now)), orderBy: [{ startDate: "asc" }, { id: "asc" }], take, select: eventSelect }),
    prisma.lifeEvent.count({ where: eventsWhere(pastEventWhere(now)) }),
    prisma.lifeEvent.count({ where: eventsWhere(plannedEventWhere(now)) }),
    reflectionsBy("user"),
    reflectionsBy("agent"),
    prisma.lifeReflection.count({ where: { ...reflectionWhere, authorType: "user" } }),
    prisma.lifeReflection.count({ where: { ...reflectionWhere, authorType: "agent" } }),
    prisma.lifeChange.findMany({
      where: goalChangeWhere,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take,
      select: { entityId: true, action: true, createdAt: true },
    }),
    prisma.lifeChange.count({ where: goalChangeWhere }),
    prisma.lifeChange.findMany({
      where: threadChangeWhere,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take,
      select: { entityId: true, action: true, createdAt: true },
    }),
    prisma.lifeChange.count({ where: threadChangeWhere }),
    prisma.lifeThread.findMany({
      where: startedWhere,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take,
      select: { id: true, title: true, type: true, status: true, createdAt: true },
    }),
    prisma.lifeThread.count({ where: startedWhere }),
    prisma.lifeThread.findMany({ where: touchedWhere, orderBy: { id: "asc" }, take, select: { id: true } }),
    prisma.lifeThread.count({ where: touchedWhere }),
    prisma.timeLog.aggregate({ where: { curriculum: { userId }, date: within }, _sum: { minutes: true } }),
    prisma.timeLog.groupBy({ by: ["curriculumId"], where: { curriculum: { userId }, date: within } }),
    prisma.topic.count({ where: { phase: { curriculum: { userId } }, completed: true, updatedAt: within } }),
    prisma.lifeReview.findMany({
      where: reviewWhere,
      orderBy: [{ periodStart: "asc" }, { id: "asc" }],
      take,
      select: { id: true, period: true, title: true, authorType: true, sourceLabel: true, createdAt: true },
    }),
    prisma.lifeReview.count({ where: reviewWhere }),
  ]);

  const goalIds = [...new Set(goalChanges.map((change) => change.entityId))];
  const threadIds = [...new Set(statusChanges.map((change) => change.entityId))];
  const [goalRows, threadRows, excerpts] = await Promise.all([
    prisma.lifeGoal.findMany({
      where: { userId, id: { in: goalIds }, thread: { visibility: visible } },
      select: { id: true, title: true, status: true, threadId: true },
    }),
    prisma.lifeThread.findMany({ where: { userId, id: { in: threadIds }, visibility: visible }, select: { id: true, title: true } }),
    options.excerpts
      ? reflectionExcerpts(userId, [...yours, ...agentInterpretations].map((reflection) => reflection.id))
      : Promise.resolve(null),
  ]);
  const goalById = new Map(goalRows.map((goal) => [goal.id, goal]));
  const threadById = new Map(threadRows.map((thread) => [thread.id, thread]));

  const outcomeCount = (statuses: string[]) =>
    outcomeCounts.filter((row) => statuses.includes(row.status)).reduce((sum, row) => sum + row._count._all, 0);
  const serializeOutcomeFact = ({ threads, domains, ...outcome }: (typeof accomplished)[number]) => ({
    ...outcome,
    threads,
    domains,
  });
  const serializeReflectionFact = (reflection: (typeof yours)[number]) => {
    const { thread, ...rest } = reflection;
    const excerpt = excerpts?.get(reflection.id);
    return {
      ...rest,
      ...(excerpts ? { body: excerpt?.excerpt ?? "", bodyIsExcerpt: (excerpt?.length ?? 0) > REFLECTION_EXCERPT_LENGTH } : {}),
      threadId: visibleThreadId(actor, { threadId: reflection.threadId, thread }),
    };
  };
  const knownMinutes = activityMinutes._count.humanMinutes;

  const totals = {
    outcomes: {
      accomplished: outcomeCount([...ACCOMPLISHED_OUTCOME_STATUSES]),
      reported: outcomeCount(["reported"]),
      planned: outcomeCount(["planned"]),
    },
    events: { happened: happenedCount, planned: plannedEventCount },
    reflections: { yours: yoursCount, agentInterpretations: agentCount },
    goals: goalChangeCount,
    threads: { started: startedCount, statusChanges: statusChangeCount, touched: touchedCount },
    savedReviews: reviewCount,
  };
  const listed = [
    [totals.outcomes.accomplished, accomplished.length],
    [totals.outcomes.reported, reported.length],
    [totals.outcomes.planned, planned.length],
    [happenedCount, happened.length],
    [plannedEventCount, plannedEvents.length],
    [yoursCount, yours.length],
    [agentCount, agentInterpretations.length],
    [goalChangeCount, goalChanges.length],
    [statusChangeCount, statusChanges.length],
    [startedCount, started.length],
    [touchedCount, touched.length],
    [reviewCount, reviews.length],
  ];

  return {
    outcomes: {
      accomplished: accomplished.map(serializeOutcomeFact),
      reported: reported.map(serializeOutcomeFact),
      planned: planned.map(serializeOutcomeFact),
    },
    activities: {
      count: activityCount,
      humanMinutes: knownMinutes ? (activityMinutes._sum.humanMinutes ?? 0) : null,
      humanMinutesUnknownCount: activityCount - knownMinutes,
      humanMinutesEstimatedCount: activityEstimated,
      byClassification: Object.fromEntries(
        ACTIVITY_CLASSIFICATIONS.map((key) => [key, activityClasses.find((row) => row.classification === key)?._count._all ?? 0]),
      ),
    },
    events: {
      happened: happened.map((event) => ({ ...event, timeframe: "historical" as const })),
      planned: plannedEvents,
    },
    reflections: {
      yours: yours.map(serializeReflectionFact),
      agentInterpretations: agentInterpretations.map(serializeReflectionFact),
    },
    goals: goalChanges
      .map((change) => {
        const goal = goalById.get(change.entityId);
        return goal ? { id: goal.id, title: goal.title, threadId: goal.threadId, status: change.action.slice(7), at: change.createdAt } : null;
      })
      .filter(Boolean),
    threads: {
      started,
      statusChanges: statusChanges
        .map((change) => {
          const thread = threadById.get(change.entityId);
          return thread ? { id: thread.id, title: thread.title, status: change.action.slice(7), at: change.createdAt } : null;
        })
        .filter(Boolean),
      touched: touched.map((thread) => thread.id),
    },
    learning: {
      minutesLogged: timeLogs._sum.minutes ?? 0,
      curriculumsTouched: curriculumsTouched.length,
      topicsCompleted: topics,
      topicsCompletedNote: "Counted by when a completed topic was last updated, which is approximate.",
    },
    savedReviews: reviews,
    /** Every list above holds at most this many items. */
    listLimit: SUMMARY_LIST_LIMIT,
    /** True when at least one list was cut at listLimit; `totals` has the full counts. */
    truncated: listed.some(([total, shown]) => total > shown),
    totals,
  };
}

async function restingThreads(actor: LifeActor, inactiveDays: number) {
  const cutoff = daysAgo(inactiveDays);
  return prisma.lifeThread.findMany({
    where: {
      userId: actor.userId,
      visibility: { in: readableVisibilities(actor) },
      status: { in: CURRENT_THREAD_STATUSES },
      confirmation: "confirmed",
      OR: [{ lastMeaningfulAt: { lt: cutoff } }, { lastMeaningfulAt: null, createdAt: { lt: cutoff } }],
    },
    orderBy: { lastMeaningfulAt: "asc" },
    take: 20,
    select: { id: true, title: true, status: true, lastMeaningfulAt: true, createdAt: true },
  });
}

export async function getPeriodSummary(actor: LifeActor, period: Period, anchor: Date) {
  const settings = await getLifeSettings(actor.userId);
  const range = periodBounds(period, anchor, settings.timeZone);
  const facts = await periodFacts(actor, range, { excerpts: period === "annual" });
  const resting = await restingThreads(actor, settings.inactiveThreadDays);
  const quiet =
    facts.totals.outcomes.accomplished === 0 &&
    facts.activities.count === 0 &&
    facts.totals.events.happened === 0 &&
    facts.totals.reflections.yours === 0 &&
    facts.learning.minutesLogged === 0;

  const summary = {
    period,
    timeZone: settings.timeZone,
    start: range.start,
    end: range.end,
    quiet,
    quietNote: quiet ? "A quiet stretch is part of a life too. Nothing here needs catching up." : null,
    ...facts,
    resting: {
      threads: resting,
      note: `Threads with nothing meaningful recorded in ${settings.inactiveThreadDays} days. Resting is fine; you can pause or archive them if they no longer matter.`,
    },
    aiUsage: settings.aiUsageEnabled ? await getAiUsage(actor, range) : null,
  };

  if (period !== "annual") return summary;

  const visible = { in: readableVisibilities(actor) };
  const now = new Date();
  const [currentThreads, closedThreads, importantRows, upcoming] = await Promise.all([
    prisma.lifeThread.findMany({
      where: { userId: actor.userId, visibility: visible, status: { in: CURRENT_THREAD_STATUSES }, confirmation: "confirmed" },
      select: { id: true, title: true, status: true, priority: true },
      take: 50,
    }),
    prisma.lifeThread.findMany({
      where: {
        userId: actor.userId,
        visibility: visible,
        status: { in: ["paused", "completed", "archived"] },
        statusChangedAt: { gte: range.start, lt: range.end },
      },
      select: { id: true, title: true, status: true, statusChangedAt: true },
      take: 50,
    }),
    prisma.lifeReflection.findMany({
      where: {
        userId: actor.userId,
        visibility: visible,
        important: true,
        status: "active",
        createdAt: { gte: range.start, lt: range.end },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, kind: true, createdAt: true },
      take: 50,
    }),
    prisma.lifeEvent.findMany({
      where: { userId: actor.userId, visibility: visible, confirmation: { not: "dismissed" }, ...plannedEventWhere(now) },
      orderBy: [{ startDate: "asc" }, { id: "asc" }],
      select: { id: true, title: true, startDate: true, datePrecision: true },
      take: 20,
    }),
  ]);
  const excerpts = await reflectionExcerpts(actor.userId, importantRows.map((row) => row.id));
  const importantReflections = importantRows.map((row) => {
    const excerpt = excerpts.get(row.id);
    return { ...row, body: excerpt?.excerpt ?? "", bodyIsExcerpt: (excerpt?.length ?? 0) > REFLECTION_EXCERPT_LENGTH };
  });

  const creative = new Set(["creative_work", "software", "professional"]);
  const learned = new Set(["skill", "capability"]);
  const hints: Record<(typeof ANNUAL_REVIEW_PROMPTS)[number]["key"], unknown> = {
    created: facts.outcomes.accomplished.filter((outcome) => creative.has(outcome.category)),
    learned: {
      outcomes: facts.outcomes.accomplished.filter((outcome) => learned.has(outcome.category)),
      learning: facts.learning,
    },
    experienced: facts.events.happened,
    changed: facts.threads.statusChanges,
    becameImportant: facts.threads.started,
    stoppedBeingImportant: closedThreads,
    proudOf: [
      ...facts.outcomes.accomplished.filter((outcome) => outcome.significance),
      ...importantReflections,
    ],
    carryForward: { threads: currentThreads, planned: upcoming },
  };

  return {
    ...summary,
    prompts: ANNUAL_REVIEW_PROMPTS.map((prompt) => ({ ...prompt, related: hints[prompt.key] })),
  };
}

/* ------------------------------------------------------------- timeline */

export type TimelineItem = {
  id: string;
  kind: "outcome" | "event" | "thread_started" | "thread_status" | "goal" | "reflection";
  title: string;
  date: Date;
  endDate: Date | null;
  datePrecision: string;
  status: string | null;
  subtype: string | null;
  threadIds: string[];
  domainIds: string[];
  future: boolean;
  source: { type: string; label: string | null };
};

export const TIMELINE_KINDS = ["outcome", "event", "thread_started", "thread_status", "goal", "reflection"] as const;
type TimelineKind = (typeof TIMELINE_KINDS)[number];

function encodeCursor(item: TimelineItem) {
  return Buffer.from(`${item.date.toISOString()}|${item.kind}:${item.id}`).toString("base64url");
}

function decodeCursor(cursor: string | undefined) {
  if (!cursor) return null;
  try {
    const [iso, key] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
    const date = new Date(iso);
    const separator = key?.indexOf(":") ?? -1;
    if (Number.isNaN(date.getTime()) || !key || separator < 1) return null;
    const kind = key.slice(0, separator);
    const id = key.slice(separator + 1);
    if (!(TIMELINE_KINDS as readonly string[]).includes(kind) || !id) return null;
    return { date, key, kind: kind as TimelineKind, id };
  } catch {
    return null;
  }
}

/**
 * A long-term view across outcomes, life events, thread milestones, achieved goals and
 * important reflections, newest first. Filter by year, domain, thread or kind.
 *
 * Items sort by date, then by "kind:id", both descending. The cursor is that pair for the
 * last item of a page, and every source query starts strictly after it, so a page boundary
 * inside a run of items with the same timestamp neither skips nor repeats an item.
 */
export async function getTimeline(
  actor: LifeActor,
  filters: { year?: number; domainId?: string; threadId?: string; kinds?: string[]; eventType?: string; includeFuture?: boolean },
  page: { limit: number; cursor?: string },
) {
  const settings = await getLifeSettings(actor.userId);
  await assertThreadVisible(actor, filters.threadId);
  const visible = { in: readableVisibilities(actor) };
  const cursor = decodeCursor(page.cursor);
  if (page.cursor && !cursor) throw validationError("Invalid cursor");
  const yearRange = filters.year
    ? periodBounds("annual", new Date(Date.UTC(filters.year, 6, 1)), settings.timeZone)
    : null;
  const yearFilter = (field: string) => (yearRange ? { [field]: { gte: yearRange.start, lt: yearRange.end } } : {});
  // Rows strictly after the cursor in (date desc, "kind:id" desc) order. At the cursor's own
  // date, a kind that sorts after the cursor's kind came earlier, one that sorts before comes later.
  const afterCursor = (field: string, kind: TimelineKind) => {
    if (!cursor) return {};
    if (kind === cursor.kind) {
      return { OR: [{ [field]: { lt: cursor.date } }, { [field]: cursor.date, id: { lt: cursor.id } }] };
    }
    return kind < cursor.kind ? { [field]: { lte: cursor.date } } : { [field]: { lt: cursor.date } };
  };
  const window = (field: string, kind: TimelineKind, ...extra: object[]) => ({
    AND: [yearFilter(field), afterCursor(field, kind), ...extra],
  });
  const kinds = new Set(filters.kinds?.length ? filters.kinds : TIMELINE_KINDS);
  const take = page.limit + 1;
  const now = new Date();
  const userId = actor.userId;
  const links = visibleLinks(actor);
  const domainThreadFilter = filters.domainId ? { domains: { some: { domainId: filters.domainId } } } : {};
  const threadFilter = filters.threadId ? { threads: { some: { threadId: filters.threadId } } } : {};

  // Thread status changes live in the audit table, which has no visibility of its own, so
  // they are limited to threads the actor can see before paging.
  let statusThreadIds: string[] | null = null;
  if (kinds.has("thread_status") && (!isHuman(actor) || filters.domainId)) {
    const rows = await prisma.lifeThread.findMany({
      where: { userId, visibility: visible, ...domainThreadFilter, ...(filters.threadId ? { id: filters.threadId } : {}) },
      select: { id: true },
    });
    statusThreadIds = rows.map((row) => row.id);
  }

  const [outcomes, events, threads, threadChanges, goals, reflections] = await Promise.all([
    kinds.has("outcome")
      ? prisma.lifeOutcome.findMany({
          where: {
            userId,
            visibility: visible,
            status: filters.includeFuture ? { not: "dismissed" } : { notIn: ["dismissed", "planned"] },
            ...domainThreadFilter,
            ...threadFilter,
            // Without plans, outcomes dated in the future stay off the timeline too.
            ...window("occurredAt", "outcome", filters.includeFuture ? {} : { occurredAt: { lte: now } }),
          },
          orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
          take,
          include: { threads: links.threads, domains: links.domains },
        })
      : [],
    kinds.has("event")
      ? prisma.lifeEvent.findMany({
          where: {
            userId,
            visibility: visible,
            confirmation: { not: "dismissed" },
            ...(filters.eventType ? { eventType: filters.eventType } : {}),
            ...domainThreadFilter,
            ...threadFilter,
            ...window("startDate", "event", filters.includeFuture ? {} : pastEventWhere(now)),
          },
          orderBy: [{ startDate: "desc" }, { id: "desc" }],
          take,
          include: { threads: links.threads, domains: links.domains },
        })
      : [],
    kinds.has("thread_started")
      ? prisma.lifeThread.findMany({
          where: {
            userId,
            visibility: visible,
            confirmation: { not: "dismissed" },
            ...(filters.threadId ? { id: filters.threadId } : {}),
            ...domainThreadFilter,
            ...window("createdAt", "thread_started"),
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take,
          include: { domains: links.domains },
        })
      : [],
    kinds.has("thread_status") && (statusThreadIds === null || statusThreadIds.length > 0)
      ? prisma.lifeChange.findMany({
          where: {
            userId,
            entityType: "thread",
            action: { in: ["status:completed", "status:paused", "status:archived", "status:active", "status:ongoing"] },
            ...(statusThreadIds ? { entityId: { in: statusThreadIds } } : filters.threadId ? { entityId: filters.threadId } : {}),
            ...window("createdAt", "thread_status"),
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take,
        })
      : [],
    kinds.has("goal")
      ? prisma.lifeGoal.findMany({
          where: {
            userId,
            status: "achieved",
            achievedAt: { not: null },
            confirmation: "confirmed",
            thread: { visibility: visible, ...(filters.domainId ? { domains: { some: { domainId: filters.domainId } } } : {}) },
            ...(filters.threadId ? { threadId: filters.threadId } : {}),
            ...window("achievedAt", "goal"),
          },
          orderBy: [{ achievedAt: "desc" }, { id: "desc" }],
          take,
        })
      : [],
    kinds.has("reflection")
      ? prisma.lifeReflection.findMany({
          where: {
            userId,
            visibility: visible,
            status: "active",
            important: true,
            ...(filters.threadId ? { threadId: filters.threadId } : {}),
            ...(filters.domainId ? { domainId: filters.domainId } : {}),
            ...window("createdAt", "reflection"),
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take,
          include: { thread: { select: { visibility: true } } },
        })
      : [],
  ]);

  const changedThreadIds = [...new Set(threadChanges.map((change) => change.entityId))];
  const changedThreads = changedThreadIds.length
    ? await prisma.lifeThread.findMany({
        where: { userId, id: { in: changedThreadIds }, visibility: visible },
        select: { id: true, title: true, domains: { select: { domainId: true } } },
      })
    : [];
  const threadById = new Map(changedThreads.map((thread) => [thread.id, thread]));

  const items: TimelineItem[] = [
    ...outcomes.map((outcome) => ({
      id: outcome.id,
      kind: "outcome" as const,
      title: outcome.title,
      date: outcome.occurredAt,
      endDate: outcome.occurredEndAt,
      datePrecision: outcome.datePrecision,
      status: outcome.status,
      subtype: outcome.category,
      threadIds: outcome.threads.map((link) => link.threadId),
      domainIds: outcome.domains.map((link) => link.domainId),
      future: outcome.status === "planned" || outcome.occurredAt > now,
      source: { type: outcome.sourceType, label: outcome.sourceLabel },
    })),
    ...events.map((event) => ({
      id: event.id,
      kind: "event" as const,
      title: event.title,
      date: event.startDate,
      endDate: event.endDate,
      datePrecision: event.datePrecision,
      status: event.confirmation,
      subtype: event.eventType,
      threadIds: event.threads.map((link) => link.threadId),
      domainIds: event.domains.map((link) => link.domainId),
      future: isPlannedEvent(event, now),
      source: { type: event.sourceType, label: event.sourceLabel },
    })),
    ...threads.map((thread) => ({
      id: thread.id,
      kind: "thread_started" as const,
      title: thread.title,
      date: thread.createdAt,
      endDate: null,
      datePrecision: "day",
      status: thread.status,
      subtype: thread.type,
      threadIds: [thread.id],
      domainIds: thread.domains.map((link) => link.domainId),
      future: false,
      source: { type: thread.sourceType, label: thread.sourceLabel },
    })),
    ...threadChanges
      .filter((change) => threadById.has(change.entityId))
      .map((change) => {
        const thread = threadById.get(change.entityId)!;
        return {
          id: change.id,
          kind: "thread_status" as const,
          title: thread.title,
          date: change.createdAt,
          endDate: null,
          datePrecision: "day",
          status: change.action.slice(7),
          subtype: null,
          threadIds: [thread.id],
          domainIds: thread.domains.map((link) => link.domainId),
          future: false,
          source: { type: change.actorType === "user" ? "user" : "agent", label: change.actorLabel },
        };
      }),
    ...goals.map((goal) => ({
      id: goal.id,
      kind: "goal" as const,
      title: goal.title,
      date: goal.achievedAt!,
      endDate: null,
      datePrecision: "day",
      status: goal.status,
      subtype: goal.kind,
      threadIds: [goal.threadId],
      domainIds: [],
      future: false,
      source: { type: goal.sourceType, label: goal.sourceLabel },
    })),
    ...reflections.map((reflection) => {
      const threadId = visibleThreadId(actor, reflection);
      return {
        id: reflection.id,
        kind: "reflection" as const,
        title: reflection.body.length > 140 ? `${reflection.body.slice(0, 137)}...` : reflection.body,
        date: reflection.createdAt,
        endDate: null,
        datePrecision: "day",
        status: reflection.authorType,
        subtype: reflection.kind,
        threadIds: threadId ? [threadId] : [],
        domainIds: reflection.domainId ? [reflection.domainId] : [],
        future: false,
        source: { type: reflection.sourceType, label: reflection.sourceLabel },
      };
    }),
  ];

  const sortKey = (item: TimelineItem) => `${item.kind}:${item.id}`;
  items.sort((a, b) => b.date.getTime() - a.date.getTime() || (sortKey(a) < sortKey(b) ? 1 : -1));
  const pageItems = items.slice(0, page.limit);
  const hasMore = items.length > page.limit;
  return {
    timeZone: settings.timeZone,
    items: pageItems,
    nextCursor: hasMore && pageItems.length ? encodeCursor(pageItems[pageItems.length - 1]) : null,
  };
}
