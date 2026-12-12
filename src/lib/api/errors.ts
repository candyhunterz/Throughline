export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "PAYLOAD_TOO_LARGE"
  | "SERVER_ERROR";

export class ApiError extends Error {
  constructor(
    public code: ApiErrorCode,
    message: string,
    public status: number,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function validationError(message = "Invalid request body", details?: unknown) {
  return new ApiError("VALIDATION_ERROR", message, 400, details);
}

export function unauthenticated(message = "Authentication required") {
  return new ApiError("UNAUTHENTICATED", message, 401);
}

export function forbidden(message = "Forbidden") {
  return new ApiError("FORBIDDEN", message, 403);
}

export function notFound(message = "Not found") {
  return new ApiError("NOT_FOUND", message, 404);
}

export function conflict(message = "Conflict", details?: unknown) {
  return new ApiError("CONFLICT", message, 409, details);
}

export function payloadTooLarge(maxBytes: number) {
  return new ApiError("PAYLOAD_TOO_LARGE", `Request body exceeds ${maxBytes} bytes`, 413);
}
