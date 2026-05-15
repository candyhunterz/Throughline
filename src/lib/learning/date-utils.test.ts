import { describe, expect, it } from "vitest";
import { addDays, daysBetween, startOfWeekMonday } from "@/lib/learning/date-utils";

describe("learning date utilities", () => {
  it("finds Monday for dates throughout a week", () => {
    const fromWednesday = startOfWeekMonday(new Date(2026, 4, 13, 12));
    const fromSunday = startOfWeekMonday(new Date(2026, 4, 17, 12));

    expect([fromWednesday.getFullYear(), fromWednesday.getMonth(), fromWednesday.getDate(), fromWednesday.getDay()]).toEqual([
      2026,
      4,
      11,
      1,
    ]);
    expect([fromSunday.getFullYear(), fromSunday.getMonth(), fromSunday.getDate(), fromSunday.getDay()]).toEqual([
      2026,
      4,
      11,
      1,
    ]);
  });

  it("adds days without mutating the original date", () => {
    const original = new Date("2026-05-11T00:00:00Z");
    const next = addDays(original, 7);

    expect(next.toISOString()).toBe("2026-05-18T00:00:00.000Z");
    expect(original.toISOString()).toBe("2026-05-11T00:00:00.000Z");
  });

  it("counts whole calendar days between dates", () => {
    expect(daysBetween(new Date(2026, 4, 10, 23), new Date(2026, 4, 17, 1))).toBe(7);
  });
});
