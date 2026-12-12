import { describe, expect, it } from "vitest";
import {
  activityCreateSchema,
  BATCH_MAX_ITEMS,
  batchSchema,
  domainCreateSchema,
  eventCreateSchema,
  evidenceCreateSchema,
  goalCreateSchema,
  goalPatchSchema,
  isValidTimeZone,
  lifeSettingsPatchSchema,
  linkSchema,
  outcomeCreateSchema,
  outcomePatchSchema,
  reflectionCreateSchema,
  resolveSchema,
  reviewCreateSchema,
  safeUrl,
  threadCreateSchema,
  threadPatchSchema,
} from "@/lib/life/validation";

const ID = "ckabcdefghijklmnopqrstuv";
const outcome = { title: "Trail run in the hills", occurredAt: "2026-05-11T10:00:00Z" };

describe("safeUrl", () => {
  it("accepts http and https links", () => {
    expect(safeUrl.parse("https://example.com/run")).toBe("https://example.com/run");
    expect(safeUrl.parse("  http://example.com  ")).toBe("http://example.com");
  });

  it.each([
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    " javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "ftp://example.com/file",
    "file:///etc/passwd",
    "mailto:ada@example.com",
    "/relative/path",
    "not a url",
  ])("rejects %s", (value) => {
    expect(safeUrl.safeParse(value).success).toBe(false);
  });

  it("caps the length", () => {
    expect(safeUrl.safeParse(`https://example.com/${"a".repeat(2000)}`).success).toBe(false);
  });

  it("is applied to every place a link can be stored", () => {
    const bad = "javascript:alert(1)";
    expect(linkSchema.safeParse({ label: "Run log", url: bad }).success).toBe(false);
    expect(evidenceCreateSchema.safeParse({ url: bad }).success).toBe(false);
    expect(activityCreateSchema.safeParse({ summary: "Run", occurredAt: outcome.occurredAt, evidenceUrl: bad }).success).toBe(false);
    expect(threadCreateSchema.safeParse({ title: "Running", links: [{ label: "x", url: bad }] }).success).toBe(false);
    expect(
      eventCreateSchema.safeParse({ title: "Race day", startDate: outcome.occurredAt, mediaLinks: [{ label: "x", url: bad }] }).success,
    ).toBe(false);
    expect(outcomeCreateSchema.safeParse({ ...outcome, evidence: [{ url: bad }] }).success).toBe(false);
  });
});

describe("enums", () => {
  it("rejects unknown enum values", () => {
    expect(outcomeCreateSchema.safeParse({ ...outcome, category: "trophy" }).success).toBe(false);
    expect(outcomeCreateSchema.safeParse({ ...outcome, status: "approved" }).success).toBe(false);
    expect(outcomeCreateSchema.safeParse({ ...outcome, visibility: "public" }).success).toBe(false);
    expect(outcomeCreateSchema.safeParse({ ...outcome, contribution: "robot" }).success).toBe(false);
    expect(threadCreateSchema.safeParse({ title: "Running", status: "failed" }).success).toBe(false);
    expect(threadCreateSchema.safeParse({ title: "Running", type: "chore" }).success).toBe(false);
    expect(activityCreateSchema.safeParse({ summary: "Run", occurredAt: outcome.occurredAt, classification: "work" }).success).toBe(false);
    expect(eventCreateSchema.safeParse({ title: "Race", startDate: outcome.occurredAt, timeframe: "someday" }).success).toBe(false);
    expect(reflectionCreateSchema.safeParse({ body: "Felt good", kind: "rant" }).success).toBe(false);
    expect(reviewCreateSchema.safeParse({ period: "daily", periodStart: outcome.occurredAt, body: "x" }).success).toBe(false);
  });

  it("has no failed goal status; letting go is a valid status", () => {
    expect(goalPatchSchema.safeParse({ status: "failed" }).success).toBe(false);
    expect(goalPatchSchema.parse({ status: "let_go" }).status).toBe("let_go");
    expect(goalPatchSchema.parse({ status: "revised" }).status).toBe("revised");
  });

  it("accepts every documented value", () => {
    expect(outcomeCreateSchema.parse({ ...outcome, category: "experience", status: "planned", visibility: "sensitive" })).toMatchObject({
      category: "experience",
      status: "planned",
      visibility: "sensitive",
    });
  });
});

describe("required fields and shapes", () => {
  it("lets a thread exist with only a title", () => {
    expect(threadCreateSchema.parse({ title: "  Learn to swim  " })).toEqual({ title: "Learn to swim" });
    expect(threadCreateSchema.safeParse({ title: "   " }).success).toBe(false);
    expect(threadCreateSchema.safeParse({}).success).toBe(false);
  });

  it("turns empty optional strings into null", () => {
    expect(threadCreateSchema.parse({ title: "Swim", description: "" }).description).toBeNull();
    expect(outcomeCreateSchema.parse({ ...outcome, occurredEndAt: "" }).occurredEndAt).toBeNull();
  });

  it("parses dates and rejects invalid ones", () => {
    expect(outcomeCreateSchema.parse(outcome).occurredAt).toEqual(new Date("2026-05-11T10:00:00Z"));
    expect(outcomeCreateSchema.safeParse({ ...outcome, occurredAt: "yesterday-ish" }).success).toBe(false);
    expect(outcomeCreateSchema.safeParse({ title: "No date" }).success).toBe(false);
  });

  it("validates ids", () => {
    expect(outcomeCreateSchema.safeParse({ ...outcome, threadIds: [ID] }).success).toBe(true);
    expect(outcomeCreateSchema.safeParse({ ...outcome, threadIds: ["1"] }).success).toBe(false);
    expect(outcomeCreateSchema.safeParse({ ...outcome, threadIds: ["../../etc"] }).success).toBe(false);
    expect(reflectionCreateSchema.safeParse({ body: "x", threadId: "nope" }).success).toBe(false);
  });

  it("requires evidence to say something", () => {
    expect(evidenceCreateSchema.safeParse({}).success).toBe(false);
    expect(evidenceCreateSchema.safeParse({ kind: "photo" }).success).toBe(false);
    expect(evidenceCreateSchema.safeParse({ title: "Finisher photo" }).success).toBe(true);
    expect(evidenceCreateSchema.safeParse({ kind: "user_confirmation" }).success).toBe(true);
  });

  it("bounds effort numbers and keeps them nullable", () => {
    const base = { summary: "Run", occurredAt: outcome.occurredAt };
    expect(activityCreateSchema.safeParse({ ...base, humanMinutes: -1 }).success).toBe(false);
    expect(activityCreateSchema.safeParse({ ...base, humanMinutes: 1.5 }).success).toBe(false);
    expect(activityCreateSchema.safeParse({ ...base, tokenCount: 1e13 }).success).toBe(false);
    expect(activityCreateSchema.parse({ ...base, humanMinutes: null }).humanMinutes).toBeNull();
    expect(activityCreateSchema.parse(base).humanMinutes).toBeUndefined();
  });

  it("caps string lengths", () => {
    expect(outcomeCreateSchema.safeParse({ ...outcome, title: "x".repeat(201) }).success).toBe(false);
    expect(domainCreateSchema.safeParse({ name: "x".repeat(81) }).success).toBe(false);
    expect(domainCreateSchema.safeParse({ name: "Health", color: "green" }).success).toBe(false);
    expect(domainCreateSchema.parse({ name: "Health", color: "#22c55e" }).color).toBe("#22c55e");
  });

  it("does not let patches carry creation-only fields", () => {
    const parsed = outcomePatchSchema.parse({ title: "New", dedupeKey: "x", idempotencyKey: "y", evidence: [] });
    expect(parsed).toEqual({ title: "New" });
    expect(threadPatchSchema.parse({ propose: true, reason: "Clearer", expectedVersion: 2 })).toEqual({
      propose: true,
      reason: "Clearer",
      expectedVersion: 2,
    });
    expect(threadPatchSchema.safeParse({ expectedVersion: 0 }).success).toBe(false);
  });

  it("allows qualitative goals", () => {
    expect(goalCreateSchema.parse({ title: "Feel at home in the water" })).toEqual({ title: "Feel at home in the water" });
    expect(goalCreateSchema.safeParse({ title: "Run", targetValue: Number.POSITIVE_INFINITY }).success).toBe(false);
  });
});

describe("resolveSchema", () => {
  it("knows the human resolutions", () => {
    expect(resolveSchema.safeParse({ entityType: "outcome", id: ID, action: "verify" }).success).toBe(true);
    expect(resolveSchema.safeParse({ entityType: "outcome", id: ID, action: "approve" }).success).toBe(false);
    // Agent-created goals and domains wait for the person too.
    expect(resolveSchema.safeParse({ entityType: "domain", id: ID, action: "confirm" }).success).toBe(true);
    expect(resolveSchema.safeParse({ entityType: "goal", id: ID, action: "dismiss" }).success).toBe(true);
    expect(resolveSchema.safeParse({ entityType: "settings", id: ID, action: "confirm" }).success).toBe(false);
  });
});

describe("settings", () => {
  it("validates IANA time zones", () => {
    expect(isValidTimeZone("America/Los_Angeles")).toBe(true);
    expect(isValidTimeZone("Asia/Kolkata")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus_Mons")).toBe(false);
    expect(lifeSettingsPatchSchema.safeParse({ timeZone: "Mars/Olympus_Mons" }).success).toBe(false);
    expect(lifeSettingsPatchSchema.parse({ timeZone: "Pacific/Auckland" }).timeZone).toBe("Pacific/Auckland");
  });

  it("rejects an empty patch and out-of-range values", () => {
    expect(lifeSettingsPatchSchema.safeParse({}).success).toBe(false);
    expect(lifeSettingsPatchSchema.safeParse({ allocationProduction: 101 }).success).toBe(false);
    expect(lifeSettingsPatchSchema.safeParse({ inactiveThreadDays: 1 }).success).toBe(false);
  });
});

describe("batchSchema", () => {
  it("accepts the four item types and rejects others", () => {
    expect(
      batchSchema.safeParse({
        items: [
          { type: "outcome", data: outcome },
          { type: "activity", data: { summary: "Run", occurredAt: outcome.occurredAt } },
          { type: "event", data: { title: "Race", startDate: outcome.occurredAt } },
          { type: "reflection", data: { body: "Legs tired, heart full" } },
        ],
      }).success,
    ).toBe(true);
    expect(batchSchema.safeParse({ items: [{ type: "thread", data: { title: "x" } }] }).success).toBe(false);
    expect(batchSchema.safeParse({ items: [] }).success).toBe(false);
  });

  it("limits the number of items", () => {
    const items = Array.from({ length: BATCH_MAX_ITEMS + 1 }, () => ({ type: "reflection", data: { body: "x" } }));
    expect(batchSchema.safeParse({ items }).success).toBe(false);
    expect(batchSchema.safeParse({ items: items.slice(1) }).success).toBe(true);
  });

  it("validates each item", () => {
    const result = batchSchema.safeParse({
      items: [
        { type: "outcome", data: outcome },
        { type: "outcome", data: { ...outcome, evidence: [{ url: "javascript:alert(1)" }] } },
      ],
    });
    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues.map((issue) => issue.path))).toContain("1");
  });
});
