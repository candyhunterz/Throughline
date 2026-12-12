import { prisma } from "@/lib/prisma";
import { conflict, forbidden, notFound } from "@/lib/api/errors";
import type { LifeActor } from "@/lib/life/actor";
import { canReadVisibility, isHuman, readableVisibilities } from "@/lib/life/actor";
import type { Tx } from "@/lib/life/db";

export type PageParams = { limit: number; cursor?: string };

/** Cursor pagination on a list already ordered by a stable key ending in id. */
export function pageArgs(page: PageParams) {
  return {
    take: page.limit + 1,
    ...(page.cursor ? { cursor: { id: page.cursor }, skip: 1 } : {}),
  };
}

export function toPage<T extends { id: string }>(rows: T[], page: PageParams) {
  const hasMore = rows.length > page.limit;
  const items = hasMore ? rows.slice(0, page.limit) : rows;
  return { items, nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null };
}

export async function getLifeSettings(userId: string, tx: Tx | typeof prisma = prisma) {
  const [existing, user] = await Promise.all([
    tx.lifeSettings.findUnique({ where: { userId } }),
    tx.user.findUnique({ where: { id: userId }, select: { timeZone: true } }),
  ]);
  let settings = existing;
  if (!settings) {
    // Only the first read writes. createMany with skipDuplicates is INSERT ... ON CONFLICT
    // DO NOTHING, so two concurrent first reads cannot race into a unique violation.
    await tx.lifeSettings.createMany({ data: [{ userId }], skipDuplicates: true });
    settings = await tx.lifeSettings.findUniqueOrThrow({ where: { userId } });
  }
  return { ...settings, timeZone: user?.timeZone ?? "UTC" };
}

export type LifeSettingsView = Awaited<ReturnType<typeof getLifeSettings>>;

export async function getUserTimeZone(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { timeZone: true } });
  return user?.timeZone ?? "UTC";
}

/** Records an agent made that the human has not confirmed yet are the agent's to revise or withdraw. */
export function isOwnUnconfirmedClaim(
  actor: LifeActor,
  record: { sourceType: string; sourceTokenId?: string | null },
  unconfirmed: boolean,
) {
  return (
    !isHuman(actor) &&
    record.sourceType === "agent" &&
    actor.tokenId !== null &&
    record.sourceTokenId === actor.tokenId &&
    unconfirmed
  );
}

export function assertAgentMayDelete(
  actor: LifeActor,
  record: { sourceType: string; sourceTokenId?: string | null },
  unconfirmed: boolean,
) {
  if (isHuman(actor)) return;
  if (!isOwnUnconfirmedClaim(actor, record, unconfirmed)) {
    throw forbidden("Agents can only delete their own unconfirmed records. Ask the person to remove this one.");
  }
}

export function bumpMeaningful(tx: Tx, userId: string, threadIds: string[] | undefined, at: Date) {
  if (!threadIds || threadIds.length === 0) return Promise.resolve();
  return tx.lifeThread
    .updateMany({
      where: { userId, id: { in: threadIds }, OR: [{ lastMeaningfulAt: null }, { lastMeaningfulAt: { lt: at } }] },
      data: { lastMeaningfulAt: at },
    })
    .then(() => undefined);
}

export function dateRangeWhere(field: string, from?: Date, to?: Date) {
  if (!from && !to) return {};
  return { [field]: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } };
}

/**
 * A dedupeKey or externalId can point at a record this actor may not read (for example one
 * the person has since marked private). Refuse rather than return or touch that record.
 */
export function assertDedupeTargetReadable(actor: LifeActor, record: { visibility: string }) {
  if (!canReadVisibility(actor, record.visibility)) {
    throw conflict("A record with this dedupeKey or externalId already exists");
  }
}

/**
 * Only the person decides who can see a record. Every agent-facing PATCH runs this before
 * anything else, so a token can neither change visibility directly nor file it as a proposal.
 */
export function assertAgentLeavesVisibility(actor: LifeActor, patch: { visibility?: unknown }, label: string) {
  if (!isHuman(actor) && patch.visibility !== undefined) {
    throw forbidden(`Only you can change who can see ${label}`);
  }
}

/** A list filter naming a thread the actor cannot see answers 404, as fetching the thread would. */
export async function assertThreadVisible(actor: LifeActor, threadId: string | undefined, tx: Tx | typeof prisma = prisma) {
  if (!threadId) return;
  const found = await tx.lifeThread.count({
    where: { id: threadId, userId: actor.userId, visibility: { in: readableVisibilities(actor) } },
  });
  if (!found) throw notFound("Thread not found");
}

/** A list filter naming an outcome the actor cannot see answers 404. */
export async function assertOutcomeVisible(actor: LifeActor, outcomeId: string | undefined, tx: Tx | typeof prisma = prisma) {
  if (!outcomeId) return;
  const found = await tx.lifeOutcome.count({
    where: { id: outcomeId, userId: actor.userId, visibility: { in: readableVisibilities(actor) } },
  });
  if (!found) throw notFound("Outcome not found");
}

/** Join-row includes that leave out links to records the actor cannot see. */
export function visibleLinks(actor: LifeActor) {
  const visibility = { in: readableVisibilities(actor) };
  return {
    threads: { select: { threadId: true }, where: { thread: { visibility } } },
    outcomes: { select: { outcomeId: true }, where: { outcome: { visibility } } },
    activities: { select: { activityId: true }, where: { activity: { visibility } } },
    domains: { select: { domainId: true } },
  } as const;
}

/** A reflection's thread, or null when the actor cannot see that thread. */
export function visibleThreadId(
  actor: LifeActor,
  reflection: { threadId: string | null; thread?: { visibility: string } | null },
) {
  if (!reflection.threadId) return null;
  if (isHuman(actor)) return reflection.threadId;
  return reflection.thread && canReadVisibility(actor, reflection.thread.visibility) ? reflection.threadId : null;
}

/**
 * An event is a plan only while it is marked planned and its start date has not passed.
 * Everything else, including a planned event whose date is now behind us, is history.
 * The stored timeframe is derived from startDate on create and when startDate changes.
 */
export function isPlannedEvent(event: { timeframe: string; startDate: Date }, now = new Date()) {
  return event.timeframe === "planned" && event.startDate >= now;
}

export function effectiveTimeframe(event: { timeframe: string; startDate: Date }, now = new Date()) {
  return isPlannedEvent(event, now) ? ("planned" as const) : ("historical" as const);
}

export function plannedEventWhere(now = new Date()) {
  return { timeframe: "planned", startDate: { gte: now } };
}

export function pastEventWhere(now = new Date()) {
  return { OR: [{ timeframe: { not: "planned" } }, { startDate: { lt: now } }] };
}

export function timeframeFor(startDate: Date, now = new Date()) {
  return startDate > now ? ("planned" as const) : ("historical" as const);
}
