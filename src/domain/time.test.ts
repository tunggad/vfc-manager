import { describe, expect, it } from "vitest";
import { addDays, utcToZoned, zonedToUtc } from "./time";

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
