import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { goalProgress, ROUTINE_THREAD_FIELDS } from "@/lib/life/threads";

const goal = (targetValue: number | null, currentValue: number | null, baselineValue: number | null = null) => ({
  targetValue,
  currentValue,
  baselineValue,
});

describe("goalProgress", () => {
  it("is null for qualitative goals without a numeric target", () => {
    expect(goalProgress(goal(null, null))).toBeNull();
    expect(goalProgress(goal(null, 12))).toBeNull();
  });

  it("is null when the current value is unknown", () => {
    expect(goalProgress(goal(10, null))).toBeNull();
    expect(goalProgress(goal(10, null, 2))).toBeNull();
  });

  it("is the share of the way from zero to the target", () => {
    expect(goalProgress(goal(10, 0))).toBe(0);
    expect(goalProgress(goal(10, 4))).toBe(0.4);
    expect(goalProgress(goal(10, 10))).toBe(1);
  });

  it("measures from the baseline when there is one", () => {
    expect(goalProgress(goal(20, 15, 10))).toBe(0.5);
  });

  it("supports goals that count down", () => {
    // From 80 down to 70: at 75 the goal is halfway there.
    expect(goalProgress(goal(70, 75, 80))).toBe(0.5);
    expect(goalProgress(goal(70, 70, 80))).toBe(1);
  });

  it("clamps to 0..1 and rounds to three decimals", () => {
    expect(goalProgress(goal(10, 15))).toBe(1);
    expect(goalProgress(goal(10, -3))).toBe(0);
    expect(goalProgress(goal(3, 1))).toBe(0.333);
    expect(goalProgress(goal(3, 2))).toBe(0.667);
  });

  it("is null when target and baseline are equal", () => {
    expect(goalProgress(goal(5, 5, 5))).toBeNull();
    expect(goalProgress(goal(0, 0))).toBeNull();
  });
});

describe("routine thread fields", () => {
  it("lets agents keep only focus, notes and links current without asking", () => {
    expect([...ROUTINE_THREAD_FIELDS].sort()).toEqual(["currentFocus", "links", "notes"]);
  });
});
