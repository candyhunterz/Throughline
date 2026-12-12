"use server";

/**
 * Server actions for the life UI. Each validates with the same Zod schemas as the Agent
 * API and calls the same services, acting as the signed-in person.
 */
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/lib/auth-helpers";
import { ApiError } from "@/lib/api/errors";
import { humanActor, type LifeActor } from "@/lib/life/actor";
import * as domains from "@/lib/life/domains";
import * as threads from "@/lib/life/threads";
import * as outcomes from "@/lib/life/outcomes";
import * as records from "@/lib/life/records";
import { resolvePending } from "@/lib/life/pending";
import { updateSettings } from "@/lib/life/settings";
import { deleteAllLifeData, exportLifeData } from "@/lib/life/data";
import { getUserTimeZone } from "@/lib/life/common";
import { periodBounds } from "@/lib/life/time";
import { createApiToken, listApiTokens, revokeApiToken } from "@/lib/learning/api-token-service";
import { apiTokenCreateSchema } from "@/lib/learning/validation";
import {
  activityCreateSchema,
  activityPatchSchema,
  domainCreateSchema,
  domainPatchSchema,
  domainReorderSchema,
  domainSeedSchema,
  eventCreateSchema,
  eventPatchSchema,
  evidenceCreateSchema,
  goalCreateSchema,
  goalObservationSchema,
  goalPatchSchema,
  lifeSettingsPatchSchema,
  outcomeCreateSchema,
  outcomePatchSchema,
  reflectionCreateSchema,
  reflectionPatchSchema,
  resolveSchema,
  reviewCreateSchema,
  reviewPatchSchema,
  threadCreateSchema,
  threadPatchSchema,
} from "@/lib/life/validation";

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

const cuid = z.string().regex(/^[a-z0-9]{20,40}$/i, "Invalid id");

async function run<T>(fn: (actor: LifeActor) => Promise<T>, paths: string[] = []): Promise<ActionResult<T>> {
  try {
    const userId = await requireAuth();
    const data = await fn(humanActor(userId));
    for (const path of new Set(["/", ...paths])) revalidatePath(path);
    // Dates and Prisma JSON values cross the server-action boundary as plain JSON.
    return { ok: true, data: JSON.parse(JSON.stringify(data)) as T };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, error: error.message };
    if (error instanceof z.ZodError) {
      const issue = error.issues[0];
      return { ok: false, error: issue ? `${issue.path.join(".") || "Input"}: ${issue.message}` : "Invalid input" };
    }
    const name = error instanceof Error ? error.name : typeof error;
    console.error(`[life action] unexpected error: ${name}`);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

/* domains */
export async function createDomainAction(input: unknown) {
  return run((actor) => domains.createDomain(actor, domainCreateSchema.parse(input)), ["/threads", "/settings"]);
}
export async function updateDomainAction(id: string, input: unknown) {
  return run((actor) => domains.updateDomain(actor, cuid.parse(id), domainPatchSchema.parse(input)), ["/threads", "/settings"]);
}
export async function deleteDomainAction(id: string) {
  return run((actor) => domains.deleteDomain(actor, cuid.parse(id)), ["/threads", "/settings"]);
}
export async function reorderDomainsAction(input: unknown) {
  return run((actor) => domains.reorderDomains(actor, domainReorderSchema.parse(input).domainIds), ["/threads", "/settings"]);
}
export async function seedDomainsAction(input: unknown) {
  return run((actor) => domains.seedStarterDomains(actor, domainSeedSchema.parse(input).names), ["/threads", "/settings"]);
}

/* threads and goals */
export async function createThreadAction(input: unknown) {
  return run(async (actor) => (await threads.createThread(actor, threadCreateSchema.parse(input))).thread, ["/threads"]);
}
export async function updateThreadAction(id: string, input: unknown) {
  return run(async (actor) => {
    const result = await threads.updateThread(actor, cuid.parse(id), threadPatchSchema.parse(input));
    return result.applied ? result.thread : null;
  }, ["/threads", `/threads/${id}`]);
}
export async function deleteThreadAction(id: string) {
  return run((actor) => threads.deleteThread(actor, cuid.parse(id)), ["/threads"]);
}
export async function createGoalAction(threadId: string, input: unknown) {
  return run(async (actor) => (await threads.createGoal(actor, cuid.parse(threadId), goalCreateSchema.parse(input))).goal, [`/threads/${threadId}`]);
}
export async function updateGoalAction(id: string, threadId: string, input: unknown) {
  return run(async (actor) => {
    const result = await threads.updateGoal(actor, cuid.parse(id), goalPatchSchema.parse(input));
    return result.applied ? result.goal : null;
  }, [`/threads/${threadId}`]);
}
export async function addGoalObservationAction(id: string, threadId: string, input: unknown) {
  return run((actor) => threads.addGoalObservation(actor, cuid.parse(id), goalObservationSchema.parse(input)), [`/threads/${threadId}`]);
}
export async function deleteGoalAction(id: string, threadId: string) {
  return run((actor) => threads.deleteGoal(actor, cuid.parse(id)), [`/threads/${threadId}`]);
}

/* outcomes and evidence */
export async function createOutcomeAction(input: unknown) {
  return run((actor) => outcomes.createOutcome(actor, outcomeCreateSchema.parse(input)), ["/outcomes", "/timeline", "/threads"]);
}
export async function updateOutcomeAction(id: string, input: unknown) {
  return run(async (actor) => {
    const result = await outcomes.updateOutcome(actor, cuid.parse(id), outcomePatchSchema.parse(input));
    return result.applied ? result.outcome : null;
  }, ["/outcomes", "/timeline"]);
}
export async function deleteOutcomeAction(id: string) {
  return run((actor) => outcomes.deleteOutcome(actor, cuid.parse(id)), ["/outcomes", "/timeline"]);
}
export async function addEvidenceAction(target: { outcomeId?: string; goalId?: string }, input: unknown) {
  return run(
    (actor) =>
      outcomes.addEvidence(
        actor,
        {
          outcomeId: target.outcomeId ? cuid.parse(target.outcomeId) : undefined,
          goalId: target.goalId ? cuid.parse(target.goalId) : undefined,
        },
        evidenceCreateSchema.parse(input),
      ),
    ["/outcomes", "/threads"],
  );
}
export async function deleteEvidenceAction(id: string) {
  return run((actor) => outcomes.deleteEvidence(actor, cuid.parse(id)), ["/outcomes", "/threads"]);
}

/* activities */
export async function createActivityAction(input: unknown) {
  return run(async (actor) => (await records.createActivity(actor, activityCreateSchema.parse(input))).activity, ["/threads", "/ai-usage"]);
}
export async function updateActivityAction(id: string, input: unknown) {
  return run((actor) => records.updateActivity(actor, cuid.parse(id), activityPatchSchema.parse(input)), ["/threads", "/ai-usage"]);
}
export async function deleteActivityAction(id: string) {
  return run((actor) => records.deleteActivity(actor, cuid.parse(id)), ["/threads", "/ai-usage"]);
}

/* events */
export async function createEventAction(input: unknown) {
  return run(async (actor) => (await records.createEvent(actor, eventCreateSchema.parse(input))).event, ["/timeline"]);
}
export async function updateEventAction(id: string, input: unknown) {
  return run(async (actor) => {
    const result = await records.updateEvent(actor, cuid.parse(id), eventPatchSchema.parse(input));
    return result.applied ? result.event : null;
  }, ["/timeline"]);
}
export async function deleteEventAction(id: string) {
  return run((actor) => records.deleteEvent(actor, cuid.parse(id)), ["/timeline"]);
}

/* reflections */
export async function createReflectionAction(input: unknown) {
  return run(async (actor) => (await records.createReflection(actor, reflectionCreateSchema.parse(input))).reflection, ["/threads", "/reviews"]);
}
export async function updateReflectionAction(id: string, input: unknown) {
  return run((actor) => records.updateReflection(actor, cuid.parse(id), reflectionPatchSchema.parse(input)), ["/threads", "/reviews"]);
}
export async function deleteReflectionAction(id: string) {
  return run((actor) => records.deleteReflection(actor, cuid.parse(id)), ["/threads", "/reviews"]);
}

/* reviews */
export async function saveReviewAction(input: unknown) {
  return run(async (actor) => {
    const parsed = reviewCreateSchema.parse(input);
    const timeZone = await getUserTimeZone(actor.userId);
    const periodEnd = parsed.periodEnd ?? periodBounds(parsed.period, parsed.periodStart, timeZone).end;
    return (await records.createReview(actor, { ...parsed, periodEnd })).review;
  }, ["/reviews"]);
}
export async function updateReviewAction(id: string, input: unknown) {
  return run((actor) => records.updateReview(actor, cuid.parse(id), reviewPatchSchema.parse(input)), ["/reviews"]);
}
export async function deleteReviewAction(id: string) {
  return run((actor) => records.deleteReview(actor, cuid.parse(id)), ["/reviews"]);
}

/* the person's decisions on agent reports */
export async function resolvePendingAction(input: unknown) {
  return run((actor) => resolvePending(actor, resolveSchema.parse(input)), ["/pending", "/outcomes", "/threads", "/timeline"]);
}

/* settings and data */
export async function updateLifeSettingsAction(input: unknown) {
  return run((actor) => updateSettings(actor, lifeSettingsPatchSchema.parse(input)), ["/settings", "/ai-usage", "/reviews"]);
}
export async function exportLifeDataAction() {
  return run(async (actor) => JSON.stringify(await exportLifeData(actor), null, 2));
}
export async function deleteAllLifeDataAction(confirmation: string) {
  return run((actor) => deleteAllLifeData(actor, z.string().max(100).parse(confirmation)), [
    "/settings",
    "/threads",
    "/outcomes",
    "/timeline",
    "/reviews",
  ]);
}

/* agent access tokens: the raw token is returned once, at creation, and never again */
export async function listApiTokensAction() {
  return run(async (actor) => listApiTokens(actor.userId));
}
export async function createApiTokenAction(input: unknown) {
  return run(async (actor) => createApiToken(actor.userId, apiTokenCreateSchema.parse(input)), ["/settings"]);
}
export async function revokeApiTokenAction(id: string) {
  return run(async (actor) => revokeApiToken(actor.userId, cuid.parse(id)), ["/settings"]);
}
