import { z } from "zod";
import { ApiError, payloadTooLarge, validationError } from "@/lib/api/errors";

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

/**
 * Reads a JSON body without ever holding more than `maxBytes` of it: a declared
 * Content-Length over the limit is refused up front, and the stream is cancelled as soon
 * as the bytes read pass the limit (a chunked or mis-declared body cannot get around it).
 */
export async function readJsonBody(request: Request, maxBytes = DEFAULT_MAX_BODY_BYTES): Promise<unknown> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw payloadTooLarge(maxBytes);
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  if (request.body) {
    const reader = request.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => undefined);
          throw payloadTooLarge(maxBytes);
        }
        chunks.push(value);
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw validationError("Invalid JSON body");
    } finally {
      reader.releaseLock();
    }
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw validationError("Invalid JSON body");
  }
}

export async function parseJsonBody<T>(
  request: Request,
  schema: z.ZodType<T>,
  options: { maxBytes?: number; parse?: (schema: z.ZodType<T>, data: unknown) => ReturnType<z.ZodType<T>["safeParse"]> } = {},
): Promise<T> {
  const body = await readJsonBody(request, options.maxBytes);
  if (!options.parse) return parseWithSchema(schema, body);
  const parsed = options.parse(schema, body);
  if (!parsed.success) {
    throw validationError("Invalid request body", z.treeifyError(parsed.error));
  }
  return parsed.data;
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
