import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ApiError } from "@/lib/api/errors";
import { optionalDateParam, parseId, parseWithSchema, rejectEmptyPatch } from "@/lib/api/validation";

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

