"use server";

/**
 * Read-only server actions for the outcome ledger, timeline and their detail views:
 * "Load more" pages and fresh copies of a single record after an edit. They follow the
 * pattern of src/actions/life.ts and call the same services as the signed-in person.
 */
import { z } from "zod";
import { requireAuth } from "@/lib/auth-helpers";
import { ApiError } from "@/lib/api/errors";
import { humanActor, type LifeActor } from "@/lib/life/actor";
import { getUserTimeZone } from "@/lib/life/common";
import { getOutcome, listOutcomes } from "@/lib/life/outcomes";
import { getEvent } from "@/lib/life/records";
import { getTimeline } from "@/lib/life/insights";
import {
  outcomeServiceFilters,
  readOutcomeFilterValues,
  readTimelineFilterValues,
  timelineServiceFilters,
  type RawParams,
} from "@/components/life/outcomes/filters";
import type { ActionResult } from "@/actions/life";

const cuid = z.string().regex(/^[a-z0-9]{20,40}$/i, "Invalid id");
const cursorSchema = z.string().min(1).max(500);
const paramsSchema = z.record(z.string().max(40), z.string().max(100)).refine((value) => Object.keys(value).length <= 20);

const PAGE_SIZE = 30;

async function read<T>(fn: (actor: LifeActor) => Promise<T>): Promise<ActionResult<T>> {
  try {
    const userId = await requireAuth();
    const data = await fn(humanActor(userId));
    return { ok: true, data: JSON.parse(JSON.stringify(data)) as T };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, error: error.message };
    if (error instanceof z.ZodError) return { ok: false, error: "Invalid input" };
    const name = error instanceof Error ? error.name : typeof error;
    console.error(`[life ui action] unexpected error: ${name}`);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

export async function loadMoreOutcomesAction(params: unknown, cursor: unknown) {
  return read(async (actor) => {
    const raw = paramsSchema.parse(params) as RawParams;
    const timeZone = await getUserTimeZone(actor.userId);
    const filters = outcomeServiceFilters(readOutcomeFilterValues(raw), timeZone);
    return listOutcomes(actor, filters, { limit: PAGE_SIZE, cursor: cursorSchema.parse(cursor) });
  });
}

export async function getOutcomeAction(id: unknown) {
  return read((actor) => getOutcome(actor, cuid.parse(id)));
}

export async function loadMoreTimelineAction(params: unknown, cursor: unknown) {
  return read(async (actor) => {
    const raw = paramsSchema.parse(params) as RawParams;
    const values = readTimelineFilterValues(raw);
    const result = await getTimeline(actor, timelineServiceFilters(values), {
      limit: PAGE_SIZE,
      cursor: cursorSchema.parse(cursor),
    });
    return { ...result, items: values.plans ? result.items : result.items.filter((item) => !item.future) };
  });
}

export async function getEventAction(id: unknown) {
  return read((actor) => getEvent(actor, cuid.parse(id)));
}
