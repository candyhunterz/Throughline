/**
 * A small SQL helper over `pg` for seeding and checking test data.
 *
 * Why not Prisma: the generated client (src/generated/prisma) is an ES module that uses
 * import.meta, and Playwright loads TypeScript test files as CommonJS in this repository,
 * so it cannot import it. Table and column names below are Prisma's defaults (the model
 * and field names, quoted), as in prisma/migrations.
 *
 * Every value goes through query parameters; table and column names are checked against a
 * strict pattern before they are quoted.
 */
import crypto from "node:crypto";
import { Pool, type QueryResultRow } from "pg";

export type Row = Record<string, unknown>;

/** Marks a value for a JSONB column, so arrays are not sent as Postgres arrays. */
export class Json {
  constructor(readonly value: unknown) {}
}
export const json = (value: unknown) => new Json(value);

/** Tables whose primary key is a Prisma cuid() string, generated on the client. */
const TEXT_ID_TABLES = new Set([
  "User",
  "ApiToken",
  "LifeSettings",
  "LifeDomain",
  "LifeThread",
  "LifeGoal",
  "LifeGoalObservation",
  "LifeOutcome",
  "LifeEvidence",
  "LifeActivity",
  "LifeEvent",
  "LifeReflection",
  "LifeReview",
  "LifeChangeProposal",
  "LifeChange",
]);

/** Tables with a Prisma @updatedAt column, which has no database default. */
const UPDATED_AT_TABLES = new Set([
  "User",
  "ApiToken",
  "Curriculum",
  "Phase",
  "Topic",
  "LifeSettings",
  "LifeDomain",
  "LifeThread",
  "LifeGoal",
  "LifeOutcome",
  "LifeActivity",
  "LifeEvent",
  "LifeReflection",
  "LifeReview",
  "LifeChangeProposal",
]);

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

function ident(name: string) {
  if (!IDENTIFIER.test(name)) throw new Error(`Unexpected SQL identifier: ${name}`);
  return `"${name}"`;
}

/** An id shaped like Prisma's cuid(): lowercase letters and digits, 25 characters. */
export function newId() {
  return `c${crypto.randomBytes(18).toString("hex").slice(0, 24)}`;
}

/**
 * Prisma stores DateTime as UTC in `timestamp(3) without time zone`. Postgres ignores an
 * offset in a literal for that type, so dates always travel as UTC ISO strings.
 */
function toParam(value: unknown) {
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Json) return JSON.stringify(value.value);
  return value;
}

export class TestDb {
  private readonly pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString, max: 4 });
  }

  async query<T extends QueryResultRow = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
    const result = await this.pool.query<T>(sql, params.map(toParam));
    return result.rows;
  }

  async one<T extends QueryResultRow = Row>(sql: string, params: unknown[] = []): Promise<T> {
    const rows = await this.query<T>(sql, params);
    if (rows.length !== 1) throw new Error(`Expected one row, got ${rows.length}: ${sql}`);
    return rows[0];
  }

  /** Inserts one row and returns it. Fills `id` and `updatedAt` the way Prisma would. */
  async insert<T extends QueryResultRow = Row & { id: string }>(table: string, row: Row): Promise<T> {
    const values: Row = { ...row };
    if (TEXT_ID_TABLES.has(table) && values.id === undefined) values.id = newId();
    if (UPDATED_AT_TABLES.has(table) && values.updatedAt === undefined) values.updatedAt = new Date();
    const columns = Object.keys(values).filter((key) => values[key] !== undefined);
    const sql = `INSERT INTO ${ident(table)} (${columns.map(ident).join(", ")}) VALUES (${columns
      .map((_, index) => `$${index + 1}`)
      .join(", ")}) RETURNING *`;
    return this.one<T>(sql, columns.map((column) => values[column]));
  }

  /** Counts rows in a table matching simple equality conditions. */
  async count(table: string, where: Row = {}): Promise<number> {
    const keys = Object.keys(where);
    const clause = keys.length ? ` WHERE ${keys.map((key, index) => `${ident(key)} = $${index + 1}`).join(" AND ")}` : "";
    const row = await this.one<{ count: string }>(
      `SELECT count(*)::text AS count FROM ${ident(table)}${clause}`,
      keys.map((key) => where[key]),
    );
    return Number(row.count);
  }

  /**
   * Deletes fictional test users (and, through ON DELETE CASCADE, everything they own).
   * Only ever touches emails in the e2e test domain.
   */
  async deleteTestUsers(domain: string, ids?: string[]) {
    if (!/^[a-z0-9.-]+\.test$/i.test(domain)) throw new Error(`Refusing to delete users outside a .test domain: ${domain}`);
    const pattern = `%@${domain}`;
    if (ids) {
      if (ids.length === 0) return 0;
      const rows = await this.query(`DELETE FROM "User" WHERE email LIKE $1 AND id = ANY($2::text[]) RETURNING id`, [pattern, ids]);
      return rows.length;
    }
    const rows = await this.query(`DELETE FROM "User" WHERE email LIKE $1 RETURNING id`, [pattern]);
    return rows.length;
  }

  async close() {
    await this.pool.end();
  }
}
