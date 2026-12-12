import { z } from "zod";
import { payloadTooLarge, validationError } from "@/lib/api/errors";

/** Default JSON body limit. Batch ingestion raises it explicitly. */
export const DEFAULT_MAX_BODY_BYTES = 256 * 1024;

export function parseId(value: string | undefined, name = "id") {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw validationError(`Invalid ${name}`);
  }
  return id;
}

/** Life records use cuid string ids. */
export function parseCuid(value: string | undefined | null, name = "id") {
  if (!value || !/^[a-z0-9]{20,40}$/i.test(value)) {
    throw validationError(`Invalid ${name}`);
  }
  return value;
}

export async function readJsonBody(request: Request, maxBytes = DEFAULT_MAX_BODY_BYTES): Promise<unknown> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw payloadTooLarge(maxBytes);
  }

  let text: string;
  try {
    text = await request.text();
  } catch {
    throw validationError("Invalid JSON body");
  }

  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw payloadTooLarge(maxBytes);
  }

  try {
    return JSON.parse(text);
  } catch {
    throw validationError("Invalid JSON body");
  }
}

export async function parseJsonBody<T>(
  request: Request,
  schema: z.ZodType<T>,
  options: { maxBytes?: number } = {},
): Promise<T> {
  const body = await readJsonBody(request, options.maxBytes);
  return parseWithSchema(schema, body);
}

export function parseWithSchema<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw validationError("Invalid request body", z.treeifyError(parsed.error));
  }
  return parsed.data;
}

export function rejectEmptyPatch(data: object) {
  if (Object.keys(data).length === 0) {
    throw validationError("Request body must include at least one field");
  }
}

export function optionalDateParam(value: string | null, name: string) {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw validationError(`Invalid ${name}`);
  }
  return date;
}

export type PageParams = { limit: number; cursor?: string };

export function parsePageParams(params: URLSearchParams, defaultLimit = 50, maxLimit = 100): PageParams {
  const rawLimit = params.get("limit");
  let limit = defaultLimit;
  if (rawLimit !== null) {
    limit = Number(rawLimit);
    if (!Number.isInteger(limit) || limit < 1 || limit > maxLimit) {
      throw validationError(`Invalid limit (1-${maxLimit})`);
    }
  }
  const cursor = params.get("cursor") ?? undefined;
  if (cursor !== undefined) parseCuid(cursor, "cursor");
  return { limit, cursor };
}

/** Reads `If-Match: "3"`, `If-Match: W/"3"` or `If-Match: 3` as an expected version. */
export function expectedVersionFromHeaders(request: Request): number | undefined {
  const header = request.headers.get("if-match");
  if (!header) return undefined;
  const version = Number(header.replace(/^W\//, "").replaceAll('"', "").trim());
  if (!Number.isInteger(version) || version < 1) {
    throw validationError("Invalid If-Match version");
  }
  return version;
}

export function idempotencyKeyFromHeaders(request: Request): string | undefined {
  const key = request.headers.get("idempotency-key")?.trim();
  if (!key) return undefined;
  if (key.length > 200) throw validationError("Idempotency-Key is too long");
  return key;
}
