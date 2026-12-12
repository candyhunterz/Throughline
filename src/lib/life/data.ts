/**
 * Export and permanent deletion of life data. Both are available only to the person in a
 * signed-in browser session, never to API tokens.
 *
 * Both work through each table in pages, so neither holds a whole account in memory or in
 * one transaction.
 */
import { prisma } from "@/lib/prisma";
import { validationError } from "@/lib/api/errors";
import type { LifeActor } from "@/lib/life/actor";
import { requireHuman } from "@/lib/life/actor";

export const EXPORT_FORMAT_VERSION = 1;

/** Rows read per query while exporting. */
export const EXPORT_PAGE_SIZE = 500;
/** Rows deleted per statement while deleting everything. */
export const DELETE_BATCH_SIZE = 1000;

type Row = Record<string, unknown> & { id: string };
type PageReader = (userId: string, after: string | undefined, take: number) => Promise<Row[]>;

/** Cursor paging on (sort field, id): stable even when many rows share one sort value. */
const paged =
  (read: (args: { where: { userId: string }; take: number; skip?: number; cursor?: { id: string } }) => Promise<Row[]>): PageReader =>
  (userId, after, take) =>
    read({ where: { userId }, take, ...(after ? { skip: 1, cursor: { id: after } } : {}) });

// Internal token ids are an implementation detail; provenance keeps the readable label.
const strip = ({ userId: _u, sourceTokenId: _t, ...row }: Row) => row;

const EXPORT_TABLES: { key: string; read: PageReader; map: (row: Row) => Record<string, unknown> }[] = [
  {
    key: "domains",
    read: paged((args) => prisma.lifeDomain.findMany({ ...args, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] })),
    map: strip,
  },
  {
    key: "threads",
    read: paged((args) =>
      prisma.lifeThread.findMany({ ...args, include: { domains: { select: { domainId: true } } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] }),
    ),
    map: strip,
  },
  {
    key: "goals",
    read: paged((args) => prisma.lifeGoal.findMany({ ...args, include: { observations: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] })),
    map: strip,
  },
  {
    key: "outcomes",
    read: paged((args) =>
      prisma.lifeOutcome.findMany({
        ...args,
        include: {
          threads: { select: { threadId: true } },
          domains: { select: { domainId: true } },
          activities: { select: { activityId: true } },
        },
        orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
      }),
    ),
    map: strip,
  },
  {
    key: "evidence",
    read: paged((args) => prisma.lifeEvidence.findMany({ ...args, orderBy: [{ capturedAt: "asc" }, { id: "asc" }] })),
    map: strip,
  },
  {
    key: "activities",
    read: paged((args) =>
      prisma.lifeActivity.findMany({ ...args, include: { threads: { select: { threadId: true } } }, orderBy: [{ occurredAt: "asc" }, { id: "asc" }] }),
    ),
    map: strip,
  },
  {
    key: "events",
    read: paged((args) =>
      prisma.lifeEvent.findMany({
        ...args,
        include: { threads: { select: { threadId: true } }, domains: { select: { domainId: true } } },
        orderBy: [{ startDate: "asc" }, { id: "asc" }],
      }),
    ),
    map: strip,
  },
  {
    key: "reflections",
    read: paged((args) => prisma.lifeReflection.findMany({ ...args, orderBy: [{ createdAt: "asc" }, { id: "asc" }] })),
    map: strip,
  },
  {
    key: "reviews",
    read: paged((args) => prisma.lifeReview.findMany({ ...args, orderBy: [{ periodStart: "asc" }, { id: "asc" }] })),
    map: strip,
  },
  {
    key: "proposals",
    read: paged((args) => prisma.lifeChangeProposal.findMany({ ...args, orderBy: [{ createdAt: "asc" }, { id: "asc" }] })),
    map: strip,
  },
  {
    key: "history",
    read: paged((args) => prisma.lifeChange.findMany({ ...args, orderBy: [{ createdAt: "asc" }, { id: "asc" }] })),
    map: ({ userId: _u, tokenId: _t, ...row }) => row,
  },
];

async function* tableRows(table: (typeof EXPORT_TABLES)[number], userId: string, pageSize: number) {
  let after: string | undefined;
  for (;;) {
    const rows = await table.read(userId, after, pageSize);
    for (const row of rows) yield table.map(row);
    if (rows.length < pageSize) return;
    after = rows[rows.length - 1].id;
  }
}

async function exportHeader(userId: string, exportedAt: Date) {
  const [user, settings] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true, timeZone: true } }),
    prisma.lifeSettings.findUnique({ where: { userId } }),
  ]);
  return {
    format: "throughline-life-export",
    version: EXPORT_FORMAT_VERSION,
    exportedAt,
    account: user,
    settings: settings ? (({ userId: _u, ...rest }) => rest)(settings) : null,
  };
}

/** The whole export as one object. Used by the web app's export action. */
export async function exportLifeData(actor: LifeActor, options: { pageSize?: number; exportedAt?: Date } = {}) {
  requireHuman(actor, "Only you can export your data");
  const result: Record<string, unknown> = await exportHeader(actor.userId, options.exportedAt ?? new Date());
  for (const table of EXPORT_TABLES) {
    const rows: Record<string, unknown>[] = [];
    for await (const row of tableRows(table, actor.userId, options.pageSize ?? EXPORT_PAGE_SIZE)) rows.push(row);
    result[table.key] = rows;
  }
  return result;
}

const indent = (text: string, spaces: number) => text.replace(/\n/g, `\n${" ".repeat(spaces)}`);

/**
 * The export as JSON text, table by table, a page at a time. The concatenated chunks are
 * exactly `JSON.stringify(exportLifeData(...), null, 2)` for the same moment.
 */
export async function* exportLifeDataJson(actor: LifeActor, options: { pageSize?: number; exportedAt?: Date } = {}) {
  requireHuman(actor, "Only you can export your data");
  const pageSize = options.pageSize ?? EXPORT_PAGE_SIZE;
  const header = await exportHeader(actor.userId, options.exportedAt ?? new Date());
  const entries = Object.entries(header);
  yield `{\n${entries.map(([key, value]) => `  ${JSON.stringify(key)}: ${indent(JSON.stringify(value, null, 2), 2)}`).join(",\n")}`;
  for (const table of EXPORT_TABLES) {
    yield `,\n  ${JSON.stringify(table.key)}: [`;
    let first = true;
    for await (const row of tableRows(table, actor.userId, pageSize)) {
      yield `${first ? "\n" : ",\n"}    ${indent(JSON.stringify(row, null, 2), 4)}`;
      first = false;
    }
    yield first ? "]" : "\n  ]";
  }
  yield "\n}";
}

export const DELETE_CONFIRMATION = "delete my life data";

type BatchTable = { findMany(args: unknown): Promise<{ id: string }[]>; deleteMany(args: unknown): Promise<{ count: number }> };

async function deleteInBatches(table: BatchTable, where: Record<string, unknown>, batchSize: number) {
  let total = 0;
  for (;;) {
    const ids = (await table.findMany({ where, select: { id: true }, take: batchSize })).map((row) => row.id);
    if (!ids.length) return total;
    // Each batch is its own statement, so it commits on its own.
    total += (await table.deleteMany({ where: { ...where, id: { in: ids } } })).count;
  }
}

/**
 * Permanently deletes every life record, its history, pending proposals and the
 * idempotency records agents left behind. Learning data and the account are untouched.
 *
 * Works table by table in batches. If it is interrupted, running it again finishes the job:
 * every step deletes whatever is left and the settings row goes last.
 */
export async function deleteAllLifeData(actor: LifeActor, confirmation: string, options: { batchSize?: number } = {}) {
  requireHuman(actor, "Only you can delete your data");
  if (confirmation.trim().toLowerCase() !== DELETE_CONFIRMATION) {
    throw validationError(`Type "${DELETE_CONFIRMATION}" to confirm`);
  }
  const userId = actor.userId;
  const size = options.batchSize ?? DELETE_BATCH_SIZE;
  const batch = (table: unknown, where: Record<string, unknown> = { userId }) => deleteInBatches(table as BatchTable, where, size);
  const counts = {
    reflections: await batch(prisma.lifeReflection),
    reviews: await batch(prisma.lifeReview),
    evidence: await batch(prisma.lifeEvidence),
    activities: await batch(prisma.lifeActivity),
    outcomes: await batch(prisma.lifeOutcome),
    events: await batch(prisma.lifeEvent),
    goals: await batch(prisma.lifeGoal),
    threads: await batch(prisma.lifeThread),
    domains: await batch(prisma.lifeDomain),
    proposals: await batch(prisma.lifeChangeProposal),
    history: await batch(prisma.lifeChange),
    agentRequests: await batch(prisma.agentRequest, { userId, endpoint: { startsWith: "life:" } }),
  };
  await prisma.lifeSettings.deleteMany({ where: { userId } });
  return { deleted: true, counts };
}
