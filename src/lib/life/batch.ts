/**
 * Batch ingestion for agents and integrations. A batch is all-or-nothing: if any item is
 * invalid or references a record the person does not own, nothing is written and the
 * error names the item. Items with a dedupeKey or externalId that already exists are
 * reported as deduplicated instead of being written twice.
 */
import { prisma } from "@/lib/prisma";
import { ApiError, conflict } from "@/lib/api/errors";
import type { LifeActor } from "@/lib/life/actor";
import { hashBody, transaction, type Tx } from "@/lib/life/db";
import { assertDedupeTargetReadable } from "@/lib/life/common";
import { corroborateOutcome, insertOutcome } from "@/lib/life/outcomes";
import { insertActivity, insertEvent, insertReflection } from "@/lib/life/records";
import type { BatchInput } from "@/lib/life/validation";

export type BatchItemResult = {
  index: number;
  type: "outcome" | "activity" | "event" | "reflection";
  id: string;
  status: "created" | "deduplicated" | "replayed";
};

const ENDPOINT = "life:batch";

async function processItem(tx: Tx, actor: LifeActor, item: BatchInput["items"][number], index: number, sourceLabel?: string): Promise<BatchItemResult> {
  try {
    switch (item.type) {
      case "outcome": {
        const data = { ...item.data, sourceLabel: item.data.sourceLabel ?? sourceLabel };
        if (data.dedupeKey) {
          const existing = await tx.lifeOutcome.findUnique({
            where: { userId_dedupeKey: { userId: actor.userId, dedupeKey: data.dedupeKey } },
            select: { id: true, visibility: true },
          });
          if (existing) {
            assertDedupeTargetReadable(actor, existing);
            await corroborateOutcome(tx, actor, existing.id, data);
            return { index, type: "outcome", id: existing.id, status: "deduplicated" };
          }
        }
        const outcome = await insertOutcome(tx, actor, data);
        return { index, type: "outcome", id: outcome.id, status: "created" };
      }
      case "activity": {
        const data = { ...item.data, sourceLabel: item.data.sourceLabel ?? sourceLabel };
        if (data.dedupeKey) {
          const existing = await tx.lifeActivity.findUnique({
            where: { userId_dedupeKey: { userId: actor.userId, dedupeKey: data.dedupeKey } },
            select: { id: true, visibility: true },
          });
          if (existing) assertDedupeTargetReadable(actor, existing);
          if (existing) return { index, type: "activity", id: existing.id, status: "deduplicated" };
        }
        const activity = await insertActivity(tx, actor, data);
        return { index, type: "activity", id: activity.id, status: "created" };
      }
      case "event": {
        const data = { ...item.data, sourceLabel: item.data.sourceLabel ?? sourceLabel };
        if (data.dedupeKey) {
          const existing = await tx.lifeEvent.findUnique({
            where: { userId_dedupeKey: { userId: actor.userId, dedupeKey: data.dedupeKey } },
            select: { id: true, visibility: true },
          });
          if (existing) assertDedupeTargetReadable(actor, existing);
          if (existing) return { index, type: "event", id: existing.id, status: "deduplicated" };
        }
        const event = await insertEvent(tx, actor, data);
        return { index, type: "event", id: event.id, status: "created" };
      }
      case "reflection": {
        const data = { ...item.data, sourceLabel: item.data.sourceLabel ?? sourceLabel };
        if (data.externalId) {
          const existing = await tx.lifeReflection.findUnique({
            where: { userId_externalId: { userId: actor.userId, externalId: data.externalId } },
            select: { id: true, visibility: true },
          });
          if (existing) assertDedupeTargetReadable(actor, existing);
          if (existing) return { index, type: "reflection", id: existing.id, status: "deduplicated" };
        }
        const reflection = await insertReflection(tx, actor, data);
        return { index, type: "reflection", id: reflection.id, status: "created" };
      }
    }
  } catch (error) {
    if (error instanceof ApiError) {
      throw new ApiError(error.code, `Item ${index}: ${error.message}`, error.status, { index, ...((error.details as object) ?? {}) });
    }
    throw error;
  }
}

function duplicateKeys(input: BatchInput) {
  const seen = new Set<string>();
  for (const [index, item] of input.items.entries()) {
    const key =
      "dedupeKey" in item.data && item.data.dedupeKey
        ? `${item.type}:dedupe:${item.data.dedupeKey}`
        : item.type === "reflection" && item.data.externalId
          ? `reflection:external:${item.data.externalId}`
          : null;
    if (!key) continue;
    if (seen.has(key)) throw conflict(`Item ${index} repeats a dedupeKey or externalId used earlier in this batch`, { index });
    seen.add(key);
  }
}

export async function ingestBatch(actor: LifeActor, input: BatchInput, headerKey?: string) {
  duplicateKeys(input);
  const key = input.idempotencyKey ?? headerKey;
  const requestHash = hashBody(input);

  const replay = async () => {
    if (!key) return null;
    const previous = await prisma.agentRequest.findUnique({
      where: { userId_endpoint_idempotencyKey: { userId: actor.userId, endpoint: ENDPOINT, idempotencyKey: key } },
    });
    if (previous) {
      if (previous.requestHash !== requestHash) {
        throw conflict("Idempotency key was already used with a different request body", { idempotencyKey: key });
      }
      const results = JSON.parse(previous.resourceKey ?? "[]") as BatchItemResult[];
      return { replayed: true, results: results.map((result) => ({ ...result, status: "replayed" as const })) };
    }
    return null;
  };

  const previous = await replay();
  if (previous) return previous;

  const results = await transaction(async (tx) => {
    const request = key
      ? await tx.agentRequest.create({
          data: { userId: actor.userId, endpoint: ENDPOINT, idempotencyKey: key, requestHash, resourceType: "batch" },
        })
      : null;
    const processed: BatchItemResult[] = [];
    for (const [index, item] of input.items.entries()) {
      processed.push(await processItem(tx, actor, item, index, input.sourceLabel));
    }
    if (request) {
      await tx.agentRequest.update({ where: { id: request.id }, data: { resourceKey: JSON.stringify(processed) } });
    }
    return processed;
  }).catch(async (error) => {
    // The same batch sent twice at once: the second waits for the first and replays it.
    if (typeof error === "object" && error && "code" in error && error.code === "P2002" && key) {
      const raced = await replay();
      if (raced) return raced;
    }
    if (typeof error === "object" && error && "code" in error && error.code === "P2002") {
      throw conflict("Another request wrote one of these records at the same moment. Retrying the batch is safe.");
    }
    throw error;
  });
  if (!Array.isArray(results)) return results;

  return {
    replayed: false,
    results,
    counts: {
      created: results.filter((result) => result.status === "created").length,
      deduplicated: results.filter((result) => result.status === "deduplicated").length,
    },
  };
}
