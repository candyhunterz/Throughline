import { afterEach, describe, expect, it } from "vitest";
import {
  daysAgo,
  parseLifeDate,
  parseLifeQueryDate,
  parseAnchor,
  periodBounds,
  startOfZonedDay,
  wallClock,
  zonedDayKey,
  zonedTimeToUtc,
  zonedYear,
  zoneOffsetMs,
} from "@/lib/life/time";

const HOUR = 3_600_000;
const iso = (date: Date) => date.toISOString();

function bounds(period: "weekly" | "monthly" | "annual", anchor: string, timeZone: string) {
  const { start, end } = periodBounds(period, new Date(anchor), timeZone);
  return { start: iso(start), end: iso(end), hours: (end.getTime() - start.getTime()) / HOUR };
}

describe("zonedTimeToUtc", () => {
  it("converts local midnight to the right UTC instant in several zones", () => {
    expect(iso(zonedTimeToUtc(2026, 5, 11, "UTC"))).toBe("2026-05-11T00:00:00.000Z");
    expect(iso(zonedTimeToUtc(2026, 5, 11, "America/Los_Angeles"))).toBe("2026-05-11T07:00:00.000Z");
    expect(iso(zonedTimeToUtc(2026, 1, 11, "America/Los_Angeles"))).toBe("2026-01-11T08:00:00.000Z");
    expect(iso(zonedTimeToUtc(2026, 1, 1, "Asia/Kolkata"))).toBe("2025-12-31T18:30:00.000Z");
    expect(iso(zonedTimeToUtc(2026, 7, 1, "Pacific/Auckland"))).toBe("2026-06-30T12:00:00.000Z");
    expect(iso(zonedTimeToUtc(2026, 1, 1, "Pacific/Auckland"))).toBe("2025-12-31T11:00:00.000Z");
  });

  it("handles the days either side of a DST change", () => {
    // Europe/London springs forward at 01:00 UTC on Sunday 29 March 2026.
    expect(iso(zonedTimeToUtc(2026, 3, 29, "Europe/London"))).toBe("2026-03-29T00:00:00.000Z");
    expect(iso(zonedTimeToUtc(2026, 3, 30, "Europe/London"))).toBe("2026-03-29T23:00:00.000Z");
    // and falls back at 01:00 UTC on Sunday 25 October 2026.
    expect(iso(zonedTimeToUtc(2026, 10, 25, "Europe/London"))).toBe("2026-10-24T23:00:00.000Z");
    expect(iso(zonedTimeToUtc(2026, 10, 26, "Europe/London"))).toBe("2026-10-26T00:00:00.000Z");
    // America/Los_Angeles springs forward on 8 March 2026.
    expect(iso(zonedTimeToUtc(2026, 3, 8, "America/Los_Angeles"))).toBe("2026-03-08T08:00:00.000Z");
    expect(iso(zonedTimeToUtc(2026, 3, 9, "America/Los_Angeles"))).toBe("2026-03-09T07:00:00.000Z");
  });

  it("honours hour and minute", () => {
    expect(iso(zonedTimeToUtc(2026, 5, 17, "America/Los_Angeles", 23, 30))).toBe("2026-05-18T06:30:00.000Z");
    expect(iso(zonedTimeToUtc(2026, 5, 11, "Asia/Kolkata", 12))).toBe("2026-05-11T06:30:00.000Z");
  });
});

describe("zoneOffsetMs and wallClock", () => {
  it("reports half-hour and DST-dependent offsets", () => {
    expect(zoneOffsetMs(new Date("2026-01-15T00:00:00Z"), "Asia/Kolkata")).toBe(5.5 * HOUR);
    expect(zoneOffsetMs(new Date("2026-01-15T00:00:00Z"), "America/Los_Angeles")).toBe(-8 * HOUR);
    expect(zoneOffsetMs(new Date("2026-07-15T00:00:00Z"), "America/Los_Angeles")).toBe(-7 * HOUR);
    expect(zoneOffsetMs(new Date("2026-01-15T00:00:00Z"), "Pacific/Auckland")).toBe(13 * HOUR);
    expect(zoneOffsetMs(new Date("2026-07-15T00:00:00Z"), "Pacific/Auckland")).toBe(12 * HOUR);
  });

  it("reads midnight as hour 0, not 24", () => {
    expect(wallClock(new Date("2026-05-11T07:00:00Z"), "America/Los_Angeles")).toEqual({
      year: 2026,
      month: 5,
      day: 11,
      hour: 0,
      minute: 0,
      second: 0,
    });
  });
});

describe("periodBounds", () => {
  it("starts weeks on Monday in the person's zone, not UTC", () => {
    // Sunday 23:30 in Los Angeles is already Monday in UTC.
    const lateSunday = "2026-05-18T06:30:00.000Z";
    expect(bounds("weekly", lateSunday, "America/Los_Angeles")).toEqual({
      start: "2026-05-11T07:00:00.000Z",
      end: "2026-05-18T07:00:00.000Z",
      hours: 168,
    });
    expect(bounds("weekly", lateSunday, "UTC")).toEqual({
      start: "2026-05-18T00:00:00.000Z",
      end: "2026-05-25T00:00:00.000Z",
      hours: 168,
    });
  });

  it("puts a 23:30 local Sunday outcome inside that local week", () => {
    const occurredAt = zonedTimeToUtc(2026, 5, 17, "America/Los_Angeles", 23, 30);
    const { start, end } = periodBounds("weekly", parseAnchor("2026-05-13", "America/Los_Angeles"), "America/Los_Angeles");
    expect(occurredAt.getTime()).toBeGreaterThanOrEqual(start.getTime());
    expect(occurredAt.getTime()).toBeLessThan(end.getTime());
    const next = periodBounds("weekly", parseAnchor("2026-05-18", "America/Los_Angeles"), "America/Los_Angeles");
    expect(occurredAt.getTime()).toBeLessThan(next.start.getTime());
  });

  it("gives a 167-hour week when Los Angeles springs forward and 169 when it falls back", () => {
    expect(bounds("weekly", "2026-03-08T18:00:00.000Z", "America/Los_Angeles")).toEqual({
      start: "2026-03-02T08:00:00.000Z",
      end: "2026-03-09T07:00:00.000Z",
      hours: 167,
    });
    expect(bounds("weekly", "2026-11-01T20:00:00.000Z", "America/Los_Angeles")).toEqual({
      start: "2026-10-26T07:00:00.000Z",
      end: "2026-11-02T08:00:00.000Z",
      hours: 169,
    });
  });

  it("handles London months that contain a DST change", () => {
    expect(bounds("monthly", "2026-03-15T12:00:00.000Z", "Europe/London")).toEqual({
      start: "2026-03-01T00:00:00.000Z",
      end: "2026-03-31T23:00:00.000Z",
      hours: 31 * 24 - 1,
    });
    expect(bounds("monthly", "2026-10-15T12:00:00.000Z", "Europe/London")).toEqual({
      start: "2026-09-30T23:00:00.000Z",
      end: "2026-11-01T00:00:00.000Z",
      hours: 31 * 24 + 1,
    });
    expect(bounds("weekly", "2026-03-29T12:00:00.000Z", "Europe/London")).toEqual({
      start: "2026-03-23T00:00:00.000Z",
      end: "2026-03-29T23:00:00.000Z",
      hours: 167,
    });
  });

  it("handles Auckland, where the year starts in daylight time and DST ends in April", () => {
    expect(bounds("annual", "2026-06-01T00:00:00.000Z", "Pacific/Auckland")).toEqual({
      start: "2025-12-31T11:00:00.000Z",
      end: "2026-12-31T11:00:00.000Z",
      hours: 365 * 24,
    });
    // An instant on 31 Dec UTC that is already New Year's Day in Auckland.
    expect(bounds("annual", "2026-12-31T12:00:00.000Z", "Pacific/Auckland").start).toBe("2026-12-31T11:00:00.000Z");
    expect(bounds("weekly", "2026-04-03T00:00:00.000Z", "Pacific/Auckland")).toEqual({
      start: "2026-03-29T11:00:00.000Z",
      end: "2026-04-05T12:00:00.000Z",
      hours: 169,
    });
    // Auckland springs forward on Sunday 27 September 2026.
    expect(bounds("weekly", "2026-09-26T00:00:00.000Z", "Pacific/Auckland")).toEqual({
      start: "2026-09-20T12:00:00.000Z",
      end: "2026-09-27T11:00:00.000Z",
      hours: 167,
    });
  });

  it("handles the half-hour offset of Asia/Kolkata", () => {
    // 20:00 UTC on Sunday is 01:30 on Monday in India.
    expect(bounds("weekly", "2026-05-10T20:00:00.000Z", "Asia/Kolkata")).toEqual({
      start: "2026-05-10T18:30:00.000Z",
      end: "2026-05-17T18:30:00.000Z",
      hours: 168,
    });
    expect(bounds("monthly", "2026-05-31T19:00:00.000Z", "Asia/Kolkata")).toEqual({
      start: "2026-05-31T18:30:00.000Z",
      end: "2026-06-30T18:30:00.000Z",
      hours: 30 * 24,
    });
    expect(bounds("annual", "2026-12-31T19:00:00.000Z", "Asia/Kolkata").start).toBe("2026-12-31T18:30:00.000Z");
  });

  it("rolls December into the next year for monthly bounds", () => {
    expect(bounds("monthly", "2026-12-15T12:00:00.000Z", "America/Los_Angeles")).toEqual({
      start: "2026-12-01T08:00:00.000Z",
      end: "2027-01-01T08:00:00.000Z",
      hours: 31 * 24,
    });
  });

  it("handles leap years", () => {
    expect(bounds("monthly", "2028-02-10T12:00:00.000Z", "UTC").hours).toBe(29 * 24);
    expect(bounds("annual", "2028-02-10T12:00:00.000Z", "UTC").hours).toBe(366 * 24);
  });

  describe("does not depend on the server's time zone", () => {
    const original = process.env.TZ;
    afterEach(() => {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    });

    it("gives the same bounds whatever TZ the process runs in", () => {
      const results = ["UTC", "Asia/Tokyo", "America/New_York"].map((zone) => {
        process.env.TZ = zone;
        return bounds("weekly", "2026-05-18T06:30:00.000Z", "America/Los_Angeles");
      });
      expect(results[1]).toEqual(results[0]);
      expect(results[2]).toEqual(results[0]);
    });
  });
});

describe("parseAnchor", () => {
  it("reads a bare date as noon on that day in the person's zone", () => {
    expect(iso(parseAnchor("2026-05-11", "America/Los_Angeles"))).toBe("2026-05-11T19:00:00.000Z");
    expect(iso(parseAnchor("2026-05-11", "Asia/Kolkata"))).toBe("2026-05-11T06:30:00.000Z");
    expect(iso(parseAnchor("2026-05-11", "Pacific/Auckland"))).toBe("2026-05-11T00:00:00.000Z");
    expect(zonedDayKey(parseAnchor("2026-03-08", "America/Los_Angeles"), "America/Los_Angeles")).toBe("2026-03-08");
    expect(zonedDayKey(parseAnchor("2026-04-05", "Pacific/Auckland"), "Pacific/Auckland")).toBe("2026-04-05");
  });

  it("passes full ISO timestamps through", () => {
    expect(iso(parseAnchor("2026-05-11T03:04:05.000Z", "Asia/Kolkata"))).toBe("2026-05-11T03:04:05.000Z");
  });

  it("defaults to now and rejects garbage", () => {
    const before = Date.now();
    const now = parseAnchor(null, "UTC").getTime();
    expect(now).toBeGreaterThanOrEqual(before);
    expect(now).toBeLessThanOrEqual(Date.now());
    expect(() => parseAnchor("not a date", "UTC")).toThrow(RangeError);
  });
});

describe("day helpers", () => {
  it("formats zoned day keys and years", () => {
    expect(zonedDayKey(new Date("2026-05-18T06:30:00Z"), "America/Los_Angeles")).toBe("2026-05-17");
    expect(zonedDayKey(new Date("2026-05-18T06:30:00Z"), "UTC")).toBe("2026-05-18");
    expect(zonedYear(new Date("2026-12-31T12:00:00Z"), "Pacific/Auckland")).toBe(2027);
    expect(zonedYear(new Date("2026-12-31T12:00:00Z"), "America/Los_Angeles")).toBe(2026);
  });

  it("finds the start of a zoned day", () => {
    expect(iso(startOfZonedDay(new Date("2026-05-18T06:30:00Z"), "America/Los_Angeles"))).toBe("2026-05-17T07:00:00.000Z");
    expect(iso(startOfZonedDay(new Date("2026-05-10T20:00:00Z"), "Asia/Kolkata"))).toBe("2026-05-10T18:30:00.000Z");
  });

  it("subtracts whole days", () => {
    expect(iso(daysAgo(7, new Date("2026-05-18T00:00:00Z")))).toBe("2026-05-11T00:00:00.000Z");
  });
});

describe("parseLifeDate", () => {
  const zone = "America/Los_Angeles";

  it("keeps instants that carry an offset", () => {
    expect(parseLifeDate("2026-03-10T09:30:00Z", zone)).toEqual({ date: new Date("2026-03-10T09:30:00Z"), kind: "instant" });
    expect(parseLifeDate("2026-03-10T09:30:00+02:00", zone)?.date.toISOString()).toBe("2026-03-10T07:30:00.000Z");
    expect(parseLifeDate("2026-03-10T09:30:00-0800", zone)?.date.toISOString()).toBe("2026-03-10T17:30:00.000Z");
  });

  it("reads an offset-less date-time as wall-clock time in the person's zone", () => {
    // 9:30 in Los Angeles on 10 March 2026 (PDT, UTC-7).
    expect(parseLifeDate("2026-03-10T09:30", zone)).toEqual({ date: new Date("2026-03-10T16:30:00Z"), kind: "local_datetime" });
    // Before the change to daylight time, UTC-8.
    expect(parseLifeDate("2026-03-01T09:30:00", zone)?.date.toISOString()).toBe("2026-03-01T17:30:00.000Z");
  });

  it("puts a calendar day, month or year at local noon so it never slips to a neighbouring day", () => {
    expect(parseLifeDate("2026-03-10", zone)).toEqual({ date: new Date("2026-03-10T19:00:00Z"), kind: "calendar" });
    expect(parseLifeDate("2026-03", zone)?.date.toISOString()).toBe("2026-03-01T20:00:00.000Z");
    expect(parseLifeDate("2026", zone)?.date.toISOString()).toBe("2026-01-01T20:00:00.000Z");
    expect(parseLifeDate("2026-12-31", "Pacific/Kiritimati")?.date.toISOString()).toBe("2026-12-30T22:00:00.000Z");
  });

  it("rejects what is not an ISO 8601 date", () => {
    expect(parseLifeDate("10/03/2026", zone)).toBeNull();
    expect(parseLifeDate("2026-02-30", zone)).toBeNull();
    expect(parseLifeDate("soon", zone)).toBeNull();
  });
});

describe("parseLifeQueryDate", () => {
  const LA = "America/Los_Angeles";
  it("reads a calendar day as local midnight, and as the next midnight for an upper bound", () => {
    expect(iso(parseLifeQueryDate("2026-12-01", LA, "start")!)).toBe("2026-12-01T08:00:00.000Z");
    expect(iso(parseLifeQueryDate("2026-12-01", LA, "end")!)).toBe("2026-12-02T08:00:00.000Z");
  });
  it("reads months and years whole", () => {
    expect(iso(parseLifeQueryDate("2026-12", LA, "start")!)).toBe("2026-12-01T08:00:00.000Z");
    expect(iso(parseLifeQueryDate("2026-12", LA, "end")!)).toBe("2027-01-01T08:00:00.000Z");
    expect(iso(parseLifeQueryDate("2026", LA, "end")!)).toBe("2027-01-01T08:00:00.000Z");
  });
  it("crosses a DST change at local midnight", () => {
    expect(iso(parseLifeQueryDate("2026-03-08", LA, "end")!)).toBe("2026-03-09T07:00:00.000Z");
  });
  it("keeps instants and reads wall-clock times in the zone", () => {
    expect(iso(parseLifeQueryDate("2026-12-01T09:00:00Z", LA, "end")!)).toBe("2026-12-01T09:00:00.000Z");
    expect(iso(parseLifeQueryDate("2026-12-01T09:00", LA, "start")!)).toBe("2026-12-01T17:00:00.000Z");
  });
  it("rejects invalid values", () => {
    expect(parseLifeQueryDate("2026-02-30", LA, "start")).toBeNull();
    expect(parseLifeQueryDate("yesterday", LA, "start")).toBeNull();
  });
});
