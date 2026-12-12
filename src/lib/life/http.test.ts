import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, forbidden, notFound } from "@/lib/api/errors";
import type { ApiUser } from "@/lib/api/auth";

const requireUserMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api/auth", () => ({ requireUser: requireUserMock }));

import {
  assertSameOrigin,
  boolParam,
  cuidParam,
  enumParam,
  idParam,
  intParam,
  lifeRoute,
  listParam,
  textParam,
  writeResponse,
} from "@/lib/life/http";

const ID = "ckabcdefghijklmnopqrstuv";

function request(method: string, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/life/outcomes", { method, headers });
}

const sessionUser: ApiUser = { id: "user-1", name: null, email: null, authType: "session", scopes: [] };
const tokenUser: ApiUser = {
  id: "user-1",
  name: null,
  email: null,
  authType: "token",
  scopes: ["life:write"],
  tokenId: "token-1",
  tokenLabel: "Hermes",
};

describe("assertSameOrigin", () => {
  it("allows safe methods from anywhere", () => {
    for (const method of ["GET", "HEAD", "OPTIONS"]) {
      expect(() => assertSameOrigin(request(method, { "sec-fetch-site": "cross-site", origin: "https://evil.example" }))).not.toThrow();
    }
  });

  it("refuses a cross-site write", () => {
    expect(() => assertSameOrigin(request("POST", { "sec-fetch-site": "cross-site" }))).toThrow(
      expect.objectContaining({ code: "FORBIDDEN", status: 403 }),
    );
    expect(() => assertSameOrigin(request("DELETE", { origin: "https://evil.example", host: "localhost:3000" }))).toThrow(
      expect.objectContaining({ status: 403 }),
    );
  });

  it("allows a same-origin write when no app URL is configured", () => {
    vi.stubEnv("AUTH_URL", "");
    vi.stubEnv("NEXTAUTH_URL", "");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    expect(() => assertSameOrigin(request("POST", { origin: "http://localhost:3000", host: "localhost:3000" }))).not.toThrow();
    expect(() => assertSameOrigin(request("PATCH", { "sec-fetch-site": "same-origin" }))).not.toThrow();
    expect(() => assertSameOrigin(request("POST", { "sec-fetch-site": "none" }))).not.toThrow();
    vi.unstubAllEnvs();
  });

  it("refuses a write with neither an Origin nor a same-origin Sec-Fetch-Site", () => {
    expect(() => assertSameOrigin(request("POST"))).toThrow(expect.objectContaining({ status: 403 }));
    expect(() => assertSameOrigin(request("DELETE", { "sec-fetch-site": "same-site" }))).toThrow(
      expect.objectContaining({ status: 403 }),
    );
  });

  it("compares Origin with the configured app URL, not forwarded headers", () => {
    vi.stubEnv("AUTH_URL", "https://throughline.example/");
    try {
      expect(() =>
        assertSameOrigin(request("POST", { origin: "https://throughline.example", host: "internal:3000" })),
      ).not.toThrow();
      // A client can send x-forwarded-host, so it cannot vouch for an Origin.
      expect(() =>
        assertSameOrigin(request("POST", { origin: "https://evil.example", host: "evil.example", "x-forwarded-host": "evil.example" })),
      ).toThrow(expect.objectContaining({ status: 403 }));
      // With an app URL configured, a matching Host header is not enough.
      expect(() => assertSameOrigin(request("POST", { origin: "http://internal:3000", host: "internal:3000" }))).toThrow(
        expect.objectContaining({ status: 403 }),
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("ignores x-forwarded-host when no app URL is configured", () => {
    vi.stubEnv("AUTH_URL", "");
    vi.stubEnv("NEXTAUTH_URL", "");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    try {
      expect(() =>
        assertSameOrigin(
          request("POST", { origin: "https://throughline.example", host: "internal:3000", "x-forwarded-host": "throughline.example" }),
        ),
      ).toThrow(expect.objectContaining({ status: 403 }));
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("refuses an unparseable Origin or a missing host", () => {
    expect(() => assertSameOrigin(request("POST", { origin: "null", host: "localhost:3000" }))).toThrow(
      expect.objectContaining({ status: 403 }),
    );
  });
});

describe("writeResponse", () => {
  it("uses 201 for a new record", async () => {
    const response = writeResponse({ created: true, outcome: { id: "a" } });
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({ created: true, outcome: { id: "a" } });
  });

  it("uses 200 for a replay or deduplicated write", () => {
    expect(writeResponse({ created: false, replayed: true }).status).toBe(200);
    expect(writeResponse({ created: false, deduplicated: true }).status).toBe(200);
    expect(writeResponse({ applied: true, thread: {} }).status).toBe(200);
  });

  it("uses 202 when the write became a proposal", () => {
    expect(writeResponse({ applied: false, proposal: { id: "p" } }).status).toBe(202);
    expect(writeResponse({ applied: false, created: true }).status).toBe(202);
  });
});

describe("query helpers", () => {
  it("parses ids", () => {
    expect(idParam({ id: ID })).toBe(ID);
    expect(() => idParam({ id: "1" })).toThrow(expect.objectContaining({ code: "VALIDATION_ERROR", status: 400 }));
    expect(() => idParam({ id: [ID] })).toThrow(expect.objectContaining({ status: 400 }));
    expect(() => idParam({})).toThrow(expect.objectContaining({ status: 400 }));
    expect(cuidParam(new URLSearchParams(`threadId=${ID}`), "threadId")).toBe(ID);
    expect(cuidParam(new URLSearchParams(""), "threadId")).toBeUndefined();
    expect(() => cuidParam(new URLSearchParams("threadId=bad"), "threadId")).toThrow(expect.objectContaining({ status: 400 }));
  });

  it("parses lists and rejects unknown values", () => {
    const params = new URLSearchParams("status=confirmed,reported&status=planned");
    expect(listParam(params, "status", ["confirmed", "reported", "planned"])).toEqual(["confirmed", "reported", "planned"]);
    expect(() => listParam(new URLSearchParams("status=won"), "status", ["confirmed"])).toThrow("Invalid status: won");
    expect(listParam(new URLSearchParams(""), "status")).toEqual([]);
  });

  it("parses enums, ints, booleans and text", () => {
    expect(enumParam(new URLSearchParams("period=weekly"), "period", ["weekly", "monthly"] as const)).toBe("weekly");
    expect(enumParam(new URLSearchParams(""), "period", ["weekly"] as const)).toBeUndefined();
    expect(() => enumParam(new URLSearchParams("period=daily"), "period", ["weekly"] as const)).toThrow(
      expect.objectContaining({ status: 400 }),
    );
    expect(intParam(new URLSearchParams("limit=5"), "limit", 1, 100)).toBe(5);
    expect(() => intParam(new URLSearchParams("limit=101"), "limit", 1, 100)).toThrow(expect.objectContaining({ status: 400 }));
    expect(() => intParam(new URLSearchParams("limit=1.5"), "limit", 1, 100)).toThrow(expect.objectContaining({ status: 400 }));
    expect(boolParam(new URLSearchParams("x=true"), "x")).toBe(true);
    expect(boolParam(new URLSearchParams("x=1"), "x")).toBe(true);
    expect(boolParam(new URLSearchParams("x=yes"), "x")).toBe(false);
    expect(textParam(new URLSearchParams("q=  run  "), "q")).toBe("run");
    expect(() => textParam(new URLSearchParams(`q=${"a".repeat(201)}`), "q")).toThrow(expect.objectContaining({ status: 400 }));
  });
});

describe("lifeRoute", () => {
  beforeEach(() => {
    requireUserMock.mockReset();
  });

  const context = (params: Record<string, string> = {}) => ({ params: Promise.resolve(params) });

  it("passes the scope to auth and returns plain data as 200 JSON", async () => {
    requireUserMock.mockResolvedValue(tokenUser);
    const handler = vi.fn(async ({ actor, params }) => ({ actorType: actor.actorType, id: params.id }));
    const response = await lifeRoute("life:read", handler)(request("GET"), context({ id: ID }));
    expect(requireUserMock).toHaveBeenCalledWith(expect.any(Request), "life:read");
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ actorType: "agent", id: ID });
  });

  it("refuses cross-site writes from sessions but not from tokens", async () => {
    const handler = vi.fn(async () => ({ ok: true }));
    requireUserMock.mockResolvedValue(sessionUser);
    const refused = await lifeRoute("life:write", handler)(request("POST", { "sec-fetch-site": "cross-site" }), context());
    expect(refused.status).toBe(403);
    await expect(refused.json()).resolves.toEqual({ error: { code: "FORBIDDEN", message: "Cross-site request refused" } });
    expect(handler).not.toHaveBeenCalled();

    requireUserMock.mockResolvedValue(tokenUser);
    const allowed = await lifeRoute("life:write", handler)(request("POST", { "sec-fetch-site": "cross-site" }), context());
    expect(allowed.status).toBe(200);
  });

  it("turns ApiErrors into the standard envelope", async () => {
    requireUserMock.mockResolvedValue(tokenUser);
    const conflictResponse = await lifeRoute("life:write", async () => {
      throw new ApiError("CONFLICT", "This record changed since you read it", 409, { currentVersion: 3 });
    })(request("PATCH"), context());
    expect(conflictResponse.status).toBe(409);
    await expect(conflictResponse.json()).resolves.toEqual({
      error: { code: "CONFLICT", message: "This record changed since you read it", details: { currentVersion: 3 } },
    });

    const missing = await lifeRoute("life:read", async () => {
      throw notFound("Outcome not found");
    })(request("GET"), context());
    expect(missing.status).toBe(404);
    await expect(missing.json()).resolves.toEqual({ error: { code: "NOT_FOUND", message: "Outcome not found" } });
  });

  it("reports auth failures in the envelope", async () => {
    requireUserMock.mockRejectedValue(forbidden("API token does not have the required scope"));
    const response = await lifeRoute("life:write", async () => ({}))(request("POST"), context());
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "FORBIDDEN" } });
  });

  it("hides unexpected errors behind a generic 500 without logging their message", async () => {
    requireUserMock.mockResolvedValue(tokenUser);
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await lifeRoute("life:read", async () => {
      throw new Error("secret personal text from Ada Example");
    })(request("GET"), context());
    expect(response.status).toBe(500);
    const body = await response.json();
    expect(body).toEqual({ error: { code: "SERVER_ERROR", message: "Unexpected server error" } });
    expect(JSON.stringify(log.mock.calls)).not.toContain("secret personal text");
  });

  it("returns a handler's own Response unchanged", async () => {
    requireUserMock.mockResolvedValue(tokenUser);
    const response = await lifeRoute("life:write", async () => writeResponse({ created: true }))(request("POST"), context());
    expect(response.status).toBe(201);
  });
});
