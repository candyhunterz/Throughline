import { z } from "zod";
import { validationError } from "@/lib/api/errors";

export function parseId(value: string | undefined, name = "id") {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw validationError(`Invalid ${name}`);
  }
  return id;
}

export async function parseJsonBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    throw validationError("Invalid JSON body");
  }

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

