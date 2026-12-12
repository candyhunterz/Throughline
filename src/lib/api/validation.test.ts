import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ApiError } from "@/lib/api/errors";
import { optionalDateParam, parseId, parseWithSchema, readJsonBody, rejectEmptyPatch } from "@/lib/api/validation";

describe("API validation helpers", () => {
  it("parses positive integer route ids", () => {
    expect(parseId("42")).toBe(42);
  });

  it("rejects invalid route ids with a validation error", () => {
    expect(() => parseId("abc", "topic id")).toThrow(ApiError);
    expect(() => parseId("0", "topic id")).toThrow("Invalid topic id");
    expect(() => parseId("1.5", "topic id")).toThrow("Invalid topic id");
  });

  it("parses optional date query params", () => {
    expect(optionalDateParam(null, "from")).toBeUndefined();
    expect(optionalDateParam("2026-05-11", "from")?.toISOString()).toBe("2026-05-11T00:00:00.000Z");
  });

  it("rejects invalid date query params", () => {
    expect(() => optionalDateParam("not-a-date", "from")).toThrow("Invalid from");
  });

  it("returns parsed schema data or throws a validation error", () => {
    const schema = z.object({ name: z.string().min(1) });

    expect(parseWithSchema(schema, { name: "Godot" })).toEqual({ name: "Godot" });
    expect(() => parseWithSchema(schema, { name: "" })).toThrow(ApiError);
  });

  it("rejects empty patch payloads", () => {
    expect(() => rejectEmptyPatch({})).toThrow("Request body must include at least one field");
    expect(() => rejectEmptyPatch({ name: "x" })).not.toThrow();
  });
});


describe("readJsonBody", () => {
  function streamingRequest(chunks: number, chunkSize: number) {
    let pulled = 0;
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (pulled >= chunks) return controller.close();
        pulled += 1;
        controller.enqueue(new TextEncoder().encode(pulled === 1 ? '{"a":"' + "x".repeat(chunkSize - 6) : "x".repeat(chunkSize)));
      },
      cancel() {
        cancelled = true;
      },
    });
    // No Content-Length: a chunked body declares nothing up front.
    const request = new Request("http://localhost/api/life/batch", { method: "POST", body, duplex: "half" } as RequestInit);
    return { request, pulled: () => pulled, cancelled: () => cancelled };
  }

  it("stops reading and answers 413 as soon as a chunked body passes the limit", async () => {
    const { request, pulled, cancelled } = streamingRequest(1000, 1024);
    await expect(readJsonBody(request, 4096)).rejects.toMatchObject({ code: "PAYLOAD_TOO_LARGE", status: 413 });
    expect(pulled()).toBeLessThan(10);
    expect(cancelled()).toBe(true);
  });

  it("refuses a declared Content-Length over the limit without reading", async () => {
    const request = new Request("http://localhost/api/life/batch", {
      method: "POST",
      body: JSON.stringify({ a: "x".repeat(100) }),
      headers: { "content-length": "99999" },
    });
    await expect(readJsonBody(request, 50)).rejects.toMatchObject({ status: 413 });
  });

  it("reads a body under the limit", async () => {
    const request = new Request("http://localhost/api/life/batch", { method: "POST", body: JSON.stringify({ title: "Kiln log" }) });
    await expect(readJsonBody(request, 1024)).resolves.toEqual({ title: "Kiln log" });
  });

  it("rejects malformed JSON as a validation error", async () => {
    const request = new Request("http://localhost/api/life/batch", { method: "POST", body: "{not json" });
    await expect(readJsonBody(request, 1024)).rejects.toMatchObject({ status: 400 });
  });
});
