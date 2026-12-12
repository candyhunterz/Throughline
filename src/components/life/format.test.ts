import { describe, expect, it } from "vitest";
import { formatMinutes, fromDateInputValue, toDateInputValue } from "@/components/life/format";

const ZONES = [
  "UTC",
  "America/Los_Angeles",
  "Europe/London",
  "Pacific/Auckland",
  "Asia/Kolkata",
  "Pacific/Kiritimati",
  "Pacific/Pago_Pago",
];

// Days chosen around DST changes and year ends in the zones above.
const DAYS = [
  "2026-01-01",
  "2026-03-08",
  "2026-03-09",
  "2026-03-29",
  "2026-04-05",
  "2026-09-27",
  "2026-10-25",
  "2026-11-01",
  "2026-12-31",
  "2028-02-29",
];

describe("fromDateInputValue / toDateInputValue", () => {
  it.each(ZONES)("round-trips calendar days in %s", (timeZone) => {
    for (const day of DAYS) {
      const instant = fromDateInputValue(day, timeZone);
      expect(instant).not.toBeNull();
      expect(toDateInputValue(instant, timeZone)).toBe(day);
    }
  });

  it("stores local noon so the day survives display in the same zone", () => {
    expect(fromDateInputValue("2026-05-11", "UTC")).toBe("2026-05-11T12:00:00.000Z");
    expect(fromDateInputValue("2026-05-11", "America/Los_Angeles")).toBe("2026-05-11T19:00:00.000Z");
    expect(fromDateInputValue("2026-01-11", "America/Los_Angeles")).toBe("2026-01-11T20:00:00.000Z");
    expect(fromDateInputValue("2026-05-11", "Asia/Kolkata")).toBe("2026-05-11T06:30:00.000Z");
    expect(fromDateInputValue("2026-05-11", "Pacific/Auckland")).toBe("2026-05-11T00:00:00.000Z");
    expect(fromDateInputValue("2026-01-11", "Pacific/Auckland")).toBe("2026-01-10T23:00:00.000Z");
    expect(fromDateInputValue("2026-07-01", "Europe/London")).toBe("2026-07-01T11:00:00.000Z");
  });

  it("shows an instant as the calendar day in the person's zone", () => {
    const lateSundayInLosAngeles = "2026-05-18T06:30:00.000Z";
    expect(toDateInputValue(lateSundayInLosAngeles, "America/Los_Angeles")).toBe("2026-05-17");
    expect(toDateInputValue(lateSundayInLosAngeles, "UTC")).toBe("2026-05-18");
    expect(toDateInputValue(new Date("2026-12-31T12:00:00Z"), "Pacific/Auckland")).toBe("2027-01-01");
    expect(toDateInputValue(new Date("2026-05-10T19:00:00Z"), "Asia/Kolkata")).toBe("2026-05-11");
  });

  it("rejects input that is not a YYYY-MM-DD day and handles empty values", () => {
    expect(fromDateInputValue("11/05/2026", "UTC")).toBeNull();
    expect(fromDateInputValue("2026-5-11", "UTC")).toBeNull();
    expect(fromDateInputValue("", "UTC")).toBeNull();
    expect(toDateInputValue(null, "UTC")).toBe("");
    expect(toDateInputValue(undefined, "UTC")).toBe("");
  });
});

describe("formatMinutes", () => {
  it("shows unknown as unknown, not zero", () => {
    expect(formatMinutes(null)).toBe("Unknown");
    expect(formatMinutes(undefined)).toBe("Unknown");
    expect(formatMinutes(0)).toBe("0 min");
    expect(formatMinutes(45)).toBe("45 min");
    expect(formatMinutes(120)).toBe("2 h");
    expect(formatMinutes(90)).toBe("1.5 h");
  });
});
