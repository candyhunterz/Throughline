import { prisma } from "@/lib/prisma";
import { conflict, forbidden } from "@/lib/api/errors";
import type { LifeActor } from "@/lib/life/actor";
import { canReadVisibility, isHuman } from "@/lib/life/actor";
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
  // createMany with skipDuplicates is INSERT ... ON CONFLICT DO NOTHING, so concurrent first reads
  // cannot race into a unique violation the way upsert's find-then-create can (and it is safe in a transaction).
  await tx.lifeSettings.createMany({ data: [{ userId }], skipDuplicates: true });
  const [settings, user] = await Promise.all([
    tx.lifeSettings.findUniqueOrThrow({ where: { userId } }),
    tx.user.findUnique({ where: { id: userId }, select: { timeZone: true } }),
  ]);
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
