import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { describeAiEffort } from "@/lib/life/insights";

type Effort = Parameters<typeof describeAiEffort>[0][number];

function activity(overrides: Partial<Effort> = {}): Effort {
  return {
    classification: "production",
    humanMinutes: null,
    humanMinutesEstimate: false,
    aiRuntimeMinutes: null,
    agentCount: null,
    tokenCount: null,
    aiInvolvement: "substantial",
    ...overrides,
  };
}

const allocation = { enabled: true, production: 70, optimization: 20, exploration: 10 };

describe("describeAiEffort", () => {
  it("keeps human minutes, AI runtime, agent runs and tokens separate", () => {
    const result = describeAiEffort(
      [
        activity({ humanMinutes: 30, aiRuntimeMinutes: 120, agentCount: 3, tokenCount: 50_000 }),
        activity({ humanMinutes: 15, aiRuntimeMinutes: 45, agentCount: 1, tokenCount: 2_000 }),
      ],
      allocation,
    );

    expect(result.byClassification.production).toEqual({
      activities: 2,
      humanMinutes: 45,
      humanMinutesUnknownCount: 0,
      humanMinutesEstimatedCount: 0,
      aiRuntimeMinutes: 165,
      agentRuns: 4,
      tokens: 52_000,
    });
    // No field is a blend of the measures.
    const values = Object.values(result.byClassification.production);
    expect(values).not.toContain(45 + 165);
    expect(values).not.toContain(45 + 165 + 4 + 52_000);
    expect(result.notes.join(" ")).toMatch(/never added together/);
  });

  it("reports unknown as null, never as zero", () => {
    const result = describeAiEffort([activity({ classification: "exploration" })], allocation);
    expect(result.byClassification.exploration).toEqual({
      activities: 1,
      humanMinutes: null,
      humanMinutesUnknownCount: 1,
      humanMinutesEstimatedCount: 0,
      aiRuntimeMinutes: null,
      agentRuns: null,
      tokens: null,
    });
    // A classification with no activities is also unknown, not zero.
    expect(result.byClassification.optimization.humanMinutes).toBeNull();
    expect(result.byClassification.optimization.tokens).toBeNull();
  });

  it("sums only the known values and counts the unknown and estimated ones", () => {
    const result = describeAiEffort(
      [
        activity({ humanMinutes: 30, humanMinutesEstimate: true }),
        activity({ humanMinutes: null, humanMinutesEstimate: true }),
        activity({ humanMinutes: 0, tokenCount: 0 }),
      ],
      allocation,
    );
    expect(result.byClassification.production).toMatchObject({
      activities: 3,
      humanMinutes: 30,
      humanMinutesUnknownCount: 1,
      humanMinutesEstimatedCount: 1,
      tokens: 0,
    });
  });

  it("excludes enjoyment and unclassified from the allocation", () => {
    const result = describeAiEffort(
      [
        activity({ classification: "production", humanMinutes: 60 }),
        activity({ classification: "production", humanMinutes: 60 }),
        activity({ classification: "optimization", humanMinutes: 30 }),
        activity({ classification: "exploration", humanMinutes: 30 }),
        activity({ classification: "enjoyment", humanMinutes: 600 }),
        activity({ classification: "enjoyment", humanMinutes: null }),
        activity({ classification: "unclassified", humanMinutes: null }),
      ],
      allocation,
    );

    expect(result.allocation).not.toBeNull();
    expect(result.allocation?.described).toEqual({ production: 70, optimization: 20, exploration: 10 });
    expect(result.allocation?.excluded).toEqual({ enjoyment: 2, unclassified: 1 });
    expect(result.allocation?.actual.byActivityCount).toEqual({ production: 50, optimization: 25, exploration: 25 });
    // Enjoyment's 600 minutes and the unknown enjoyment/unclassified minutes do not count.
    expect(result.allocation?.actual.byHumanMinutes).toEqual({ production: 67, optimization: 17, exploration: 17 });
    expect(result.allocation?.actual).not.toHaveProperty("enjoyment");
  });

  it("returns byHumanMinutes null when any classified activity lacks minutes", () => {
    const result = describeAiEffort(
      [
        activity({ classification: "production", humanMinutes: 60 }),
        activity({ classification: "exploration", humanMinutes: null }),
      ],
      allocation,
    );
    expect(result.allocation?.actual.byActivityCount).toEqual({ production: 50, optimization: 0, exploration: 50 });
    expect(result.allocation?.actual.byHumanMinutes).toBeNull();
  });

  it("returns null shares when there is nothing classified to describe", () => {
    const result = describeAiEffort([activity({ classification: "enjoyment", humanMinutes: 90 })], allocation);
    expect(result.allocation?.actual.byActivityCount).toBeNull();
    expect(result.allocation?.actual.byHumanMinutes).toBeNull();

    const zeroMinutes = describeAiEffort([activity({ humanMinutes: 0 })], allocation);
    expect(zeroMinutes.allocation?.actual.byActivityCount).toEqual({ production: 100, optimization: 0, exploration: 0 });
    expect(zeroMinutes.allocation?.actual.byHumanMinutes).toBeNull();
  });

  it("omits the allocation entirely when the person turned it off", () => {
    const result = describeAiEffort([activity({ humanMinutes: 10 })], { ...allocation, enabled: false });
    expect(result.allocation).toBeNull();
    expect(result.byClassification.production.humanMinutes).toBe(10);
  });

  it("handles an empty period", () => {
    const result = describeAiEffort([], allocation);
    for (const value of Object.values(result.byClassification)) {
      expect(value).toEqual({
        activities: 0,
        humanMinutes: null,
        humanMinutesUnknownCount: 0,
        humanMinutesEstimatedCount: 0,
        aiRuntimeMinutes: null,
        agentRuns: null,
        tokens: null,
      });
    }
    expect(result.allocation?.actual.byActivityCount).toBeNull();
  });
});
