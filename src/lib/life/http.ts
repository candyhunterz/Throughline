import { NextResponse } from "next/server";
import { requireUser, type ApiUser } from "@/lib/api/auth";
import { forbidden, validationError } from "@/lib/api/errors";
import { handleApiError, ok } from "@/lib/api/response";
import type { ApiTokenScope } from "@/lib/api/scopes";
import type { z } from "zod";
import { parseCuid, parseJsonBody } from "@/lib/api/validation";
import { actorFromApiUser, type LifeActor } from "@/lib/life/actor";
import { getUserTimeZone } from "@/lib/life/common";
import { parseInTimeZone } from "@/lib/life/validation";
import { parseLifeQueryDate } from "@/lib/life/time";

type RouteContext = { params: Promise<Record<string, string | string[] | undefined>> };

export type LifeHandlerContext = {
  request: Request;
  actor: LifeActor;
  apiUser: ApiUser;
  params: Record<string, string | string[] | undefined>;
  searchParams: URLSearchParams;
  /**
   * Reads and validates the JSON body. Date-only and offset-less date strings are read in
   * the person's time zone (see parseLifeDate).
   */
  parseBody: <T>(schema: z.ZodType<T>, options?: { maxBytes?: number }) => Promise<T>;
  /** The person's IANA time zone, looked up once per request. */
  timeZone: () => Promise<string>;
  /**
   * Reads a date query parameter in the person's time zone (see parseLifeQueryDate).
   * `edge: "end"` is for exclusive upper bounds such as `to`.
   */
  dateParam: (name: string, edge?: "start" | "end") => Promise<Date | undefined>;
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
      const actor = actorFromApiUser(apiUser);
      let zone: Promise<string> | null = null;
      const timeZone = () => (zone ??= getUserTimeZone(actor.userId));
      const searchParams = new URL(request.url).searchParams;
      const result = await handler({
        request,
        actor,
        apiUser,
        params,
        searchParams,
        timeZone,
        dateParam: async (name: string, edge: "start" | "end" = "start") => {
          const value = searchParams.get(name);
          if (!value) return undefined;
          const date = parseLifeQueryDate(value, await timeZone(), edge);
          if (!date) throw validationError(`Invalid ${name}`);
          return date;
        },
        parseBody: async <T>(schema: z.ZodType<T>, options: { maxBytes?: number } = {}) => {
          const zoneName = await timeZone();
          return parseJsonBody(request, schema, {
            maxBytes: options.maxBytes,
            parse: (inner, data) => parseInTimeZone(inner, data, zoneName),
          });
        },
      });
      if (result instanceof Response) return result;
      return ok(result);
    } catch (error) {
      return handleApiError(error);
    }
  };
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** The app's own origin when it is configured; otherwise null and the Host header is used. */
function configuredOrigin() {
  for (const value of [process.env.AUTH_URL, process.env.NEXTAUTH_URL, process.env.NEXT_PUBLIC_APP_URL]) {
    if (!value) continue;
    try {
      return new URL(value).origin;
    } catch {
      // A malformed setting is skipped rather than trusted.
    }
  }
  return null;
}

/**
 * Browser sessions authenticate with a cookie, so a write must come from this site.
 *
 * - `Sec-Fetch-Site: cross-site` is always refused.
 * - With an `Origin` header, it must equal the app's origin: AUTH_URL, NEXTAUTH_URL or
 *   NEXT_PUBLIC_APP_URL when one is set, else the request's own `Host`. Forwarded-host
 *   headers are not trusted, since a client can send them.
 * - Without an `Origin`, the browser must say `Sec-Fetch-Site: same-origin` or `none`.
 *   A write with neither header is refused.
 *
 * Bearer-token requests are not affected.
 */
export function assertSameOrigin(request: Request) {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return;
  const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase() ?? null;
  if (fetchSite === "cross-site") throw forbidden("Cross-site request refused");
  const origin = request.headers.get("origin");
  if (origin !== null) {
    let parsed: URL | null = null;
    try {
      parsed = new URL(origin);
    } catch {
      parsed = null;
    }
    if (!parsed || parsed.origin === "null") throw forbidden("Cross-site request refused");
    const expected = configuredOrigin();
    if (expected) {
      if (parsed.origin !== expected) throw forbidden("Cross-site request refused");
      return;
    }
    const host = request.headers.get("host");
    if (!host || parsed.host !== host) throw forbidden("Cross-site request refused");
    return;
  }
  if (fetchSite === "same-origin" || fetchSite === "none") return;
  throw forbidden("Cross-site request refused");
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
