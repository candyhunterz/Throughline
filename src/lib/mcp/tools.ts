import { z } from "zod";
import type { ApiTokenScope } from "@/lib/api/scopes";
import {
  activityCreateSchema,
  batchSchema,
  domainCreateSchema,
  eventCreateSchema,
  evidencePostSchema,
  goalCreateSchema,
  goalObservationSchema,
  outcomeCreateSchema,
  outcomePatchSchema,
  reflectionCreateSchema,
  reviewCreateSchema,
  threadCreateSchema,
  threadPatchSchema,
} from "@/lib/life/validation";
import {
  ACTIVITY_CLASSIFICATIONS,
  CONTRIBUTIONS,
  EVENT_TIMEFRAMES,
  EVENT_TYPES,
  OUTCOME_CATEGORIES,
  OUTCOME_STATUSES,
  REFLECTION_STATUSES,
  REVIEW_PERIODS,
  THREAD_STATUSES,
  THREAD_TYPES,
} from "@/lib/life/constants";
import { TIMELINE_KINDS } from "@/lib/life/insights";

import * as context from "@/app/api/life/context/route";
import * as threads from "@/app/api/life/threads/route";
import * as thread from "@/app/api/life/threads/[id]/route";
import * as threadGoals from "@/app/api/life/threads/[id]/goals/route";
import * as goal from "@/app/api/life/goals/[id]/route";
import * as goalObservations from "@/app/api/life/goals/[id]/observations/route";
import * as domains from "@/app/api/life/domains/route";
import * as outcomes from "@/app/api/life/outcomes/route";
import * as outcome from "@/app/api/life/outcomes/[id]/route";
import * as outcomeEvidence from "@/app/api/life/outcomes/[id]/evidence/route";
import * as activities from "@/app/api/life/activities/route";
import * as events from "@/app/api/life/events/route";
import * as reflections from "@/app/api/life/reflections/route";
import * as reviews from "@/app/api/life/reviews/route";
import * as summaries from "@/app/api/life/summaries/[period]/route";
import * as timeline from "@/app/api/life/timeline/route";
import * as proposals from "@/app/api/life/proposals/route";
import * as aiUsage from "@/app/api/life/ai-usage/route";
import * as batch from "@/app/api/life/batch/route";

/** A Life API route handler, as exported by an App Router route file. */
export type RouteHandler = (
  request: Request,
  context: { params: Promise<Record<string, string | string[] | undefined>> },
) => Promise<Response>;

type JsonSchema = Record<string, unknown>;

/**
 * One MCP tool. Every tool is a thin call to an existing Life API route, made with the
 * caller's own bearer token, so scopes, visibility, validation, time zones, idempotency
 * and size limits are exactly those of the HTTP API. Nothing here reads the database.
 */
export type LifeTool = {
  name: string;
  title: string;
  description: string;
  /** Hidden from tools/list when the token lacks it; the route checks it again. */
  scope: ApiTokenScope;
  method: "GET" | "POST" | "PATCH";
  handler: RouteHandler;
  /** Path template for the route's URL, e.g. /api/life/threads/:id. */
  path: string;
  /** Arguments that fill :placeholders in `path`. */
  pathArgs?: string[];
  /** Arguments sent as query parameters (GET). Arrays are joined with commas. */
  queryArgs?: string[];
  /** For POST/PATCH: every argument not in pathArgs becomes the JSON body. */
  inputSchema: JsonSchema;
  readOnly: boolean;
};

/** JSON Schema for the input side of a Zod schema (dates as strings, defaults optional). */
function fromZod(schema: z.ZodType): JsonSchema {
  const json = z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) as JsonSchema;
  delete json.$schema;
  return json;
}

function object(properties: Record<string, JsonSchema>, required: string[] = []): JsonSchema {
  return { type: "object", properties, ...(required.length ? { required } : {}), additionalProperties: false };
}

/** Adds an `id` argument (the record's id) to a body schema. */
function withId(body: JsonSchema, description: string): JsonSchema {
  const properties = { id: { type: "string", description }, ...((body.properties as Record<string, JsonSchema>) ?? {}) };
  const required = ["id", ...((body.required as string[]) ?? [])];
  return { ...body, properties, required };
}

const str = (description: string): JsonSchema => ({ type: "string", description });
const int = (description: string, minimum: number, maximum: number): JsonSchema => ({
  type: "integer",
  description,
  minimum,
  maximum,
});
const bool = (description: string): JsonSchema => ({ type: "boolean", description });
const oneOf = (values: readonly string[], description: string): JsonSchema => ({ type: "string", enum: [...values], description });
const many = (values: readonly string[], description: string): JsonSchema => ({
  description,
  anyOf: [
    { type: "string", enum: [...values] },
    { type: "array", items: { type: "string", enum: [...values] }, maxItems: values.length },
  ],
});

const DATE_HINT =
  "In the person's time zone: a calendar value (2026-12-01, 2026-12, 2026), a local time (2026-12-01T09:00) or an instant with Z or an offset.";
const page = {
  limit: int("Page size.", 1, 100),
  cursor: str("nextCursor from the previous page."),
};
const range = {
  from: str(`Start, inclusive. ${DATE_HINT}`),
  to: str(`End, exclusive. A calendar value covers that whole day, month or year. ${DATE_HINT}`),
};

export const LIFE_TOOLS: LifeTool[] = [
  /* ----------------------------------------------------------------- reading */
  {
    name: "get_context",
    title: "Read life context",
    description:
      "Start here. A compact, categorised picture of the person's life: currentFacts and historicalFacts (confirmed), userPreferences, agentInterpretations (hypotheses), unconfirmedClaims (not yet confirmed; never repeat them as facts), futurePlans and the latest review. To follow changes between runs pass since once, then keep passing changesSince.nextCursor as changesCursor.",
    scope: "life:read",
    method: "GET",
    handler: context.GET,
    path: "/api/life/context",
    queryArgs: ["windowDays", "limit", "since", "changesCursor"],
    inputSchema: object({
      windowDays: int("How many recent days count as current.", 1, 365),
      limit: int("Maximum items per section.", 1, 100),
      since: str(`Return the change feed from this point. ${DATE_HINT}`),
      changesCursor: str("changesSince.nextCursor from the previous call. Wins over since."),
    }),
    readOnly: true,
  },
  {
    name: "list_threads",
    title: "List life threads",
    description: "Lists the person's life threads (projects, goals, learning, interests, practices, transitions).",
    scope: "life:read",
    method: "GET",
    handler: threads.GET,
    path: "/api/life/threads",
    queryArgs: ["status", "domainId", "type", "q", "includeArchived", "limit", "cursor"],
    inputSchema: object({
      status: many(THREAD_STATUSES, "One status, or several."),
      domainId: str("Only threads in this domain."),
      type: oneOf(THREAD_TYPES, "Only this thread type."),
      q: str("Text to search for in titles."),
      includeArchived: bool("Include archived threads."),
      ...page,
    }),
    readOnly: true,
  },
  {
    name: "get_thread",
    title: "Read one thread",
    description: "One thread in depth: goals, milestones, recent outcomes, activities, events, reflections and history.",
    scope: "life:read",
    method: "GET",
    handler: thread.GET,
    path: "/api/life/threads/:id",
    pathArgs: ["id"],
    inputSchema: object({ id: str("The thread's id.") }, ["id"]),
    readOnly: true,
  },
  {
    name: "list_domains",
    title: "List life domains",
    description: "The person's life domains (areas such as health or career). Domains are never scored.",
    scope: "life:read",
    method: "GET",
    handler: domains.GET,
    path: "/api/life/domains",
    queryArgs: ["includeArchived"],
    inputSchema: object({ includeArchived: bool("Include archived domains.") }),
    readOnly: true,
  },
  {
    name: "list_outcomes",
    title: "List outcomes",
    description:
      "The outcome ledger. status shows how far each outcome is trusted: planned, reported (by an agent, unconfirmed), confirmed or verified by the person, dismissed.",
    scope: "life:read",
    method: "GET",
    handler: outcomes.GET,
    path: "/api/life/outcomes",
    queryArgs: ["status", "category", "contribution", "threadId", "domainId", "from", "to", "q", "limit", "cursor"],
    inputSchema: object({
      status: many(OUTCOME_STATUSES, "One status, or several."),
      category: oneOf(OUTCOME_CATEGORIES, "Only this category."),
      contribution: oneOf(CONTRIBUTIONS, "Only outcomes with this contribution."),
      threadId: str("Only outcomes linked to this thread."),
      domainId: str("Only outcomes in this domain."),
      ...range,
      q: str("Text to search for."),
      ...page,
    }),
    readOnly: true,
  },
  {
    name: "get_outcome",
    title: "Read one outcome",
    description: "One outcome with its evidence and corroborations.",
    scope: "life:read",
    method: "GET",
    handler: outcome.GET,
    path: "/api/life/outcomes/:id",
    pathArgs: ["id"],
    inputSchema: object({ id: str("The outcome's id.") }, ["id"]),
    readOnly: true,
  },
  {
    name: "list_activities",
    title: "List activities",
    description: "Effort and time spent. Activities are not outcomes; human minutes, AI runtime and tokens are separate and may be unknown.",
    scope: "life:read",
    method: "GET",
    handler: activities.GET,
    path: "/api/life/activities",
    queryArgs: ["threadId", "classification", "from", "to", "limit", "cursor"],
    inputSchema: object({
      threadId: str("Only activities linked to this thread."),
      classification: oneOf(ACTIVITY_CLASSIFICATIONS, "Only this classification."),
      ...range,
      ...page,
    }),
    readOnly: true,
  },
  {
    name: "list_events",
    title: "List life events",
    description: "Significant life events, historical or planned, with approximate dates where that is all there is.",
    scope: "life:read",
    method: "GET",
    handler: events.GET,
    path: "/api/life/events",
    queryArgs: ["timeframe", "eventType", "threadId", "domainId", "from", "to", "limit", "cursor"],
    inputSchema: object({
      timeframe: oneOf(EVENT_TIMEFRAMES, "Historical or planned."),
      eventType: oneOf(EVENT_TYPES, "Only this kind of event."),
      threadId: str("Only events linked to this thread."),
      domainId: str("Only events in this domain."),
      ...range,
      ...page,
    }),
    readOnly: true,
  },
  {
    name: "list_reflections",
    title: "List reflections",
    description: "Reflections written by the person (authorType user) and interpretations written by agents (authorType agent).",
    scope: "life:read",
    method: "GET",
    handler: reflections.GET,
    path: "/api/life/reflections",
    queryArgs: ["threadId", "domainId", "authorType", "status", "from", "to", "limit", "cursor"],
    inputSchema: object({
      threadId: str("Only reflections linked to this thread."),
      domainId: str("Only reflections in this domain."),
      authorType: oneOf(["user", "agent"], "Who wrote it."),
      status: oneOf(REFLECTION_STATUSES, "Only this status."),
      ...range,
      ...page,
    }),
    readOnly: true,
  },
  {
    name: "get_summary",
    title: "Read a period summary",
    description:
      "Structured data for a weekly, monthly or annual review in the person's time zone, with reflective prompts. Write the narrative yourself and save it with save_review.",
    scope: "life:read",
    method: "GET",
    handler: summaries.GET,
    path: "/api/life/summaries/:period",
    pathArgs: ["period"],
    queryArgs: ["date"],
    inputSchema: object(
      {
        period: oneOf(REVIEW_PERIODS, "Which period."),
        date: str("A calendar day inside the period (YYYY-MM-DD). Defaults to today."),
      },
      ["period"],
    ),
    readOnly: true,
  },
  {
    name: "get_timeline",
    title: "Browse the timeline",
    description: "Outcomes, events, thread starts and status changes, goals and reflections in date order, newest first.",
    scope: "life:read",
    method: "GET",
    handler: timeline.GET,
    path: "/api/life/timeline",
    queryArgs: ["year", "domainId", "threadId", "kind", "eventType", "includeFuture", "limit", "cursor"],
    inputSchema: object({
      year: int("Only this calendar year, in the person's time zone.", 1900, 2200),
      domainId: str("Only this domain."),
      threadId: str("Only this thread."),
      kind: many(TIMELINE_KINDS, "One kind of item, or several."),
      eventType: oneOf(EVENT_TYPES, "Only this kind of event."),
      includeFuture: bool("Include planned items dated in the future."),
      ...page,
    }),
    readOnly: true,
  },
  {
    name: "list_reviews",
    title: "List saved reviews",
    description: "Saved weekly, monthly and annual reviews, newest first.",
    scope: "life:read",
    method: "GET",
    handler: reviews.GET,
    path: "/api/life/reviews",
    queryArgs: ["period", "from", "to", "limit", "cursor"],
    inputSchema: object({ period: oneOf(REVIEW_PERIODS, "Only this period."), ...range, ...page }),
    readOnly: true,
  },
  {
    name: "list_proposals",
    title: "List your change proposals",
    description:
      "Changes you proposed and what the person decided. stale means the record changed before they decided: read it again before proposing again.",
    scope: "life:read",
    method: "GET",
    handler: proposals.GET,
    path: "/api/life/proposals",
    queryArgs: ["status"],
    inputSchema: object({ status: oneOf(["pending", "accepted", "rejected", "stale"], "Defaults to pending.") }),
    readOnly: true,
  },
  {
    name: "get_ai_usage",
    title: "Read AI usage",
    description: "Optional AI usage summary. Unknown values stay unknown; runtime, tokens, agent count and human effort are never combined.",
    scope: "life:read",
    method: "GET",
    handler: aiUsage.GET,
    path: "/api/life/ai-usage",
    queryArgs: ["period", "date", "from", "to"],
    inputSchema: object({
      period: oneOf(REVIEW_PERIODS, "Which period. Defaults to monthly."),
      date: str("A calendar day inside the period (YYYY-MM-DD)."),
      ...range,
    }),
    readOnly: true,
  },

  /* ----------------------------------------------------------------- writing */
  {
    name: "create_thread",
    title: "Propose a thread",
    description:
      "Creates a life thread. A thread you create is marked proposed (confirmation) and waits for the person to confirm it. Only a title is required.",
    scope: "life:write",
    method: "POST",
    handler: threads.POST,
    path: "/api/life/threads",
    inputSchema: fromZod(threadCreateSchema),
    readOnly: false,
  },
  {
    name: "update_thread",
    title: "Update or propose a change to a thread",
    description:
      "Changes a thread. Routine fields (current focus, notes, links) apply directly with your name on them. Important fields (title, type, status, visibility, motivation, domains) become a proposal the person accepts or rejects. Pass expectedVersion to avoid overwriting a newer change.",
    scope: "life:write",
    method: "PATCH",
    handler: thread.PATCH,
    path: "/api/life/threads/:id",
    pathArgs: ["id"],
    inputSchema: withId(fromZod(threadPatchSchema), "The thread's id."),
    readOnly: false,
  },
  {
    name: "report_outcome",
    title: "Report an outcome",
    description:
      "Reports something that came of the person's life or work. It is stored as reported and stays unconfirmed until the person confirms it; you cannot confirm or verify, and asking for those statuses still stores reported. Always send a dedupeKey derived from a stable source id, and an idempotencyKey when you might retry.",
    scope: "life:write",
    method: "POST",
    handler: outcomes.POST,
    path: "/api/life/outcomes",
    inputSchema: fromZod(outcomeCreateSchema),
    readOnly: false,
  },
  {
    name: "update_outcome",
    title: "Update or propose a change to an outcome",
    description: "Changes an outcome you reported, or proposes a change (propose: true) for the person to decide. Pass expectedVersion.",
    scope: "life:write",
    method: "PATCH",
    handler: outcome.PATCH,
    path: "/api/life/outcomes/:id",
    pathArgs: ["id"],
    inputSchema: withId(fromZod(outcomePatchSchema), "The outcome's id."),
    readOnly: false,
  },
  {
    name: "add_outcome_evidence",
    title: "Add evidence to an outcome",
    description: "Attaches evidence (a link, release, document, benchmark) to an outcome. Evidence does not confirm the outcome.",
    scope: "life:write",
    method: "POST",
    handler: outcomeEvidence.POST,
    path: "/api/life/outcomes/:id/evidence",
    pathArgs: ["id"],
    inputSchema: withId(fromZod(evidencePostSchema), "The outcome's id."),
    readOnly: false,
  },
  {
    name: "record_activity",
    title: "Record an activity",
    description:
      "Records effort or time spent. Leave a measure out when you do not know it; never guess human minutes, AI runtime or tokens.",
    scope: "life:write",
    method: "POST",
    handler: activities.POST,
    path: "/api/life/activities",
    inputSchema: fromZod(activityCreateSchema),
    readOnly: false,
  },
  {
    name: "record_event",
    title: "Record a life event",
    description: "Records a significant life event, past or planned. Approximate dates are fine (datePrecision). Events you add wait for the person to confirm them.",
    scope: "life:write",
    method: "POST",
    handler: events.POST,
    path: "/api/life/events",
    inputSchema: fromZod(eventCreateSchema),
    readOnly: false,
  },
  {
    name: "add_reflection",
    title: "Add an interpretation",
    description:
      "Saves your interpretation of a pattern or observation. It is labelled as written by you, an agent, and the person can dismiss or correct it.",
    scope: "life:write",
    method: "POST",
    handler: reflections.POST,
    path: "/api/life/reflections",
    inputSchema: fromZod(reflectionCreateSchema),
    readOnly: false,
  },
  {
    name: "create_goal",
    title: "Propose a goal or milestone",
    description: "Adds an optional goal or milestone to a thread. One you add waits for the person to confirm it.",
    scope: "life:write",
    method: "POST",
    handler: threadGoals.POST,
    path: "/api/life/threads/:id/goals",
    pathArgs: ["id"],
    inputSchema: withId(fromZod(goalCreateSchema), "The thread's id."),
    readOnly: false,
  },
  {
    name: "get_goal",
    title: "Read one goal",
    description: "One goal or milestone with its observations.",
    scope: "life:read",
    method: "GET",
    handler: goal.GET,
    path: "/api/life/goals/:id",
    pathArgs: ["id"],
    inputSchema: object({ id: str("The goal's id.") }, ["id"]),
    readOnly: true,
  },
  {
    name: "add_goal_observation",
    title: "Record progress on a goal",
    description: "Records an observed value or note on a goal. Progress is never turned into a score.",
    scope: "life:write",
    method: "POST",
    handler: goalObservations.POST,
    path: "/api/life/goals/:id/observations",
    pathArgs: ["id"],
    inputSchema: withId(fromZod(goalObservationSchema), "The goal's id."),
    readOnly: false,
  },
  {
    name: "suggest_domain",
    title: "Suggest a life domain",
    description: "Suggests a new life domain. It waits for the person to confirm it.",
    scope: "life:write",
    method: "POST",
    handler: domains.POST,
    path: "/api/life/domains",
    inputSchema: fromZod(domainCreateSchema),
    readOnly: false,
  },
  {
    name: "ingest_batch",
    title: "Ingest a batch",
    description:
      "Up to 100 outcomes, activities, events and reflections in one call. Each item is deduplicated by its dedupeKey; send an idempotencyKey for the batch.",
    scope: "life:write",
    method: "POST",
    handler: batch.POST,
    path: "/api/life/batch",
    inputSchema: fromZod(batchSchema),
    readOnly: false,
  },
  {
    name: "save_review",
    title: "Save a review",
    description: "Saves a weekly, monthly or annual review you wrote from get_summary. It is labelled as yours. Needs the life:reviews scope.",
    scope: "life:reviews",
    method: "POST",
    handler: reviews.POST,
    path: "/api/life/reviews",
    inputSchema: fromZod(reviewCreateSchema),
    readOnly: false,
  },
];
