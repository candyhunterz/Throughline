import { NextResponse } from "next/server";
import { ApiError } from "@/lib/api/errors";

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function created<T>(data: T) {
  return ok(data, { status: 201 });
}

export function apiError(status: number, code: string, message: string, details?: unknown) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details === undefined ? {} : { details }),
      },
    },
    { status },
  );
}

export function badRequest(message = "Invalid request body", details?: unknown) {
  return apiError(400, "VALIDATION_ERROR", message, details);
}

export function unauthorized(message = "Authentication required") {
  return apiError(401, "UNAUTHENTICATED", message);
}

export function notFoundResponse(message = "Not found") {
  return apiError(404, "NOT_FOUND", message);
}

export function serverError(message = "Unexpected server error") {
  return apiError(500, "SERVER_ERROR", message);
}

export function handleApiError(error: unknown) {
  if (error instanceof ApiError) {
    return apiError(error.status, error.code, error.message, error.details);
  }

  // Never log request payloads or record contents: personal data must not reach logs.
  const name = error instanceof Error ? error.name : typeof error;
  const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : undefined;
  console.error(`[api] unexpected error: ${name}${code ? ` (${code})` : ""}`);
  return serverError();
}

