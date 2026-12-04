import { describe, expect, it } from "vitest";
import { addDays, utcToZoned, weekStart, zonedToUtc } from "./time";

describe("zonedToUtc", () => {
  it("handles winter time (UTC+1)", () => {
    expect(zonedToUtc("2026-12-06", "18:30")?.toISOString()).toBe("2026-12-06T17:30:00.000Z");
  });
  it("handles summer time (UTC+2)", () => {
    expect(zonedToUtc("2026-07-05", "18:30")?.toISOString()).toBe("2026-07-05T16:30:00.000Z");
  });
  it("handles the DST switch days", () => {
    expect(zonedToUtc("2026-03-29", "12:00")?.toISOString()).toBe("2026-03-29T10:00:00.000Z");
    expect(zonedToUtc("2026-10-25", "12:00")?.toISOString()).toBe("2026-10-25T11:00:00.000Z");
  });
  it("rejects malformed or impossible input", () => {
    expect(zonedToUtc("2026-02-31", "10:00")).toBeNull();
    expect(zonedToUtc("06.12.2026", "10:00")).toBeNull();
    expect(zonedToUtc("2026-12-06", "25:00")).toBeNull();
  });
  it("round-trips with utcToZoned", () => {
    const d = zonedToUtc("2026-12-06", "09:05")!;
    expect(utcToZoned(d)).toEqual({ date: "2026-12-06", time: "09:05" });
  });
});

describe("addDays", () => {
  it("crosses month and year ends", () => {
    expect(addDays("2026-12-30", 7)).toBe("2027-01-06");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("weekStart", () => {
  it("is Monday 00:00 Berlin time, also on Sunday night and across DST", () => {
    // Sunday 2026-12-06 23:30 Berlin (22:30 UTC) → Monday 2026-11-30 00:00 Berlin = 23:00 UTC Sunday
    expect(weekStart(new Date("2026-12-06T22:30:00Z")).toISOString()).toBe("2026-11-29T23:00:00.000Z");
    // Monday 2026-12-07 00:10 Berlin → that Monday
    expect(weekStart(new Date("2026-12-06T23:10:00Z")).toISOString()).toBe("2026-12-06T23:00:00.000Z");
    // week with the switch to summer time (Sunday 2026-03-29): Monday 2026-03-23 00:00 CET
    expect(weekStart(new Date("2026-03-29T12:00:00Z")).toISOString()).toBe("2026-03-22T23:00:00.000Z");
    // the week after: Monday 2026-03-30 00:00 CEST
    expect(weekStart(new Date("2026-03-31T12:00:00Z")).toISOString()).toBe("2026-03-29T22:00:00.000Z");
  });
});
