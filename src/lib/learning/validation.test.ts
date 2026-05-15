import { describe, expect, it } from "vitest";
import {
  curriculumCreateSchema,
  curriculumImportSchema,
  noteCreateSchema,
  phaseCreateSchema,
  timeLogCreateSchema,
  topicCompleteSchema,
  topicCreateSchema,
  apiTokenCreateSchema,
} from "@/lib/learning/validation";

describe("learning API Zod schemas", () => {
  it("accepts a minimal curriculum create payload", () => {
    expect(curriculumCreateSchema.parse({ name: "Godot Sprint" })).toEqual({
      name: "Godot Sprint",
    });
  });

  it("rejects invalid curriculum status and negative goals", () => {
    expect(() => curriculumCreateSchema.parse({ name: "x", status: "deleted" })).toThrow();
    expect(() => curriculumCreateSchema.parse({ name: "x", weeklyHourGoal: -1 })).toThrow();
  });

  it("validates phase defaults and bounds", () => {
    expect(phaseCreateSchema.parse({ name: "Basics" })).toEqual({ name: "Basics" });
    expect(() => phaseCreateSchema.parse({ name: "Basics", weekStart: 0 })).toThrow();
  });

  it("validates topic payloads", () => {
    expect(
      topicCreateSchema.parse({
        name: "Install Godot",
        resourceUrl: "",
        estimatedHours: 0.5,
        completed: false,
      }),
    ).toEqual({
      name: "Install Godot",
      resourceUrl: "",
      estimatedHours: 0.5,
      completed: false,
    });
    expect(() => topicCreateSchema.parse({ name: "", cost: -1 })).toThrow();
    expect(() => topicCreateSchema.parse({ name: "x", resourceUrl: "not-a-url" })).toThrow();
  });

  it("requires positive integer minutes for time logs", () => {
    expect(timeLogCreateSchema.parse({ curriculumId: 1, minutes: 30 })).toEqual({
      curriculumId: 1,
      minutes: 30,
    });
    expect(() => timeLogCreateSchema.parse({ curriculumId: 1, minutes: 0 })).toThrow();
  });

  it("requires note content and explicit completion state", () => {
    expect(noteCreateSchema.parse({ content: "A note" })).toEqual({ content: "A note" });
    expect(topicCompleteSchema.parse({ completed: true })).toEqual({ completed: true });
    expect(() => noteCreateSchema.parse({ content: "" })).toThrow();
    expect(() => topicCompleteSchema.parse({})).toThrow();
  });

  it("validates nested curriculum imports before services run", () => {
    const payload = {
      idempotencyKey: "godot-import-1",
      curriculum: { name: "Make a Tiny 2D Game in Godot" },
      phases: [
        {
          name: "Godot Basics",
          topics: [{ name: "Install Godot", estimatedHours: 0.5 }],
        },
      ],
    };

    expect(curriculumImportSchema.parse(payload)).toEqual(payload);
    expect(() =>
      curriculumImportSchema.parse({
        idempotencyKey: "",
        curriculum: { name: "Broken" },
        phases: [{ name: "Phase", topics: [{ name: "", estimatedHours: -1 }] }],
      }),
    ).toThrow();
  });

  it("validates API token labels and scopes", () => {
    expect(apiTokenCreateSchema.parse({ label: "Hermes", scopes: ["learning:write"] })).toEqual({
      label: "Hermes",
      scopes: ["learning:write"],
    });
    expect(apiTokenCreateSchema.parse({ label: "Hermes" })).toEqual({
      label: "Hermes",
      scopes: ["learning:read"],
    });
    expect(() => apiTokenCreateSchema.parse({ label: "", scopes: ["learning:read"] })).toThrow();
    expect(() => apiTokenCreateSchema.parse({ label: "Hermes", scopes: ["admin"] })).toThrow();
  });
});
