import { NextResponse } from "next/server";
import { requireUser, type ApiUser } from "@/lib/api/auth";
import { forbidden, validationError } from "@/lib/api/errors";
import { handleApiError, ok } from "@/lib/api/response";
import type { ApiTokenScope } from "@/lib/api/scopes";
import { parseCuid } from "@/lib/api/validation";
import { actorFromApiUser, type LifeActor } from "@/lib/life/actor";

type RouteContext = { params: Promise<Record<string, string | string[] | undefined>> };

export type LifeHandlerContext = {
  request: Request;
  actor: LifeActor;
  apiUser: ApiUser;
  params: Record<string, string | string[] | undefined>;
  searchParams: URLSearchParams;
};

/**
 * Wraps a Life API handler: authenticates (session or bearer token), checks the scope,
 * and turns thrown ApiErrors into the standard error envelope. A handler may return a
 * Response or plain data (sent as 200 JSON).
 */
export function lifeRoute(scope: ApiTokenScope, handler: (context: LifeHandlerContext) => Promise<unknown>) {
  return async (request: Request, context: RouteContext) => {
    try {
      const apiUser = await requireUser(request, scope);
      if (apiUser.authType === "session") assertSameOrigin(request);
      const params = (await context?.params) ?? {};
      const result = await handler({
        request,
        actor: actorFromApiUser(apiUser),
        apiUser,
        params,
        searchParams: new URL(request.url).searchParams,
      });
      if (result instanceof Response) return result;
      return ok(result);
    } catch (error) {
      return handleApiError(error);
    }
  };
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Browser sessions authenticate with a cookie, so a write must come from this site.
 * Bearer-token requests are not affected.
 */
export function assertSameOrigin(request: Request) {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return;
  if (request.headers.get("sec-fetch-site") === "cross-site") throw forbidden("Cross-site request refused");
  const origin = request.headers.get("origin");
  if (!origin) return;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  let originHost: string | null = null;
  try {
    originHost = new URL(origin).host;
  } catch {
    originHost = null;
  }
  if (!host || originHost !== host) throw forbidden("Cross-site request refused");
}

export function idParam(params: LifeHandlerContext["params"], name = "id") {
  const value = params[name];
  return parseCuid(typeof value === "string" ? value : undefined, name);
}

/** 201 for a new record, 200 for a replay or deduplicated write, 202 when it became a proposal. */
export function writeResponse(body: Record<string, unknown> & { created?: boolean; applied?: boolean }) {
  if (body.applied === false) return NextResponse.json(body, { status: 202 });
  return NextResponse.json(body, { status: body.created ? 201 : 200 });
}

export function listParam(searchParams: URLSearchParams, name: string, allowed?: readonly string[]) {
  const values = searchParams
    .getAll(name)
    .flatMap((value) => value.split(","))
    .map((value) => value.trim())
    .filter(Boolean);
  if (allowed) {
    const invalid = values.find((value) => !allowed.includes(value));
    if (invalid) throw validationError(`Invalid ${name}: ${invalid}`);
  }
  return values;
}

export function enumParam<T extends string>(searchParams: URLSearchParams, name: string, allowed: readonly T[]) {
  const value = searchParams.get(name);
  if (value === null || value === "") return undefined;
  if (!allowed.includes(value as T)) throw validationError(`Invalid ${name}`);
  return value as T;
}

export function cuidParam(searchParams: URLSearchParams, name: string) {
  const value = searchParams.get(name);
  return value ? parseCuid(value, name) : undefined;
}

export function boolParam(searchParams: URLSearchParams, name: string) {
  const value = searchParams.get(name);
  return value === "true" || value === "1";
}

export function textParam(searchParams: URLSearchParams, name: string, max = 200) {
  const value = searchParams.get(name)?.trim();
  if (!value) return undefined;
  if (value.length > max) throw validationError(`${name} is too long`);
  return value;
}

export function intParam(searchParams: URLSearchParams, name: string, min: number, max: number) {
  const value = searchParams.get(name);
  if (value === null || value === "") return undefined;
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) throw validationError(`Invalid ${name} (${min}-${max})`);
  return number;
}
