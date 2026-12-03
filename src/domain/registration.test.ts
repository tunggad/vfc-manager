import { describe, expect, it } from "vitest";
import { promotions, registrationOpen, statusForNew, waitlistPlace, type QueueEntry } from "./registration";

const e = (id: number, status: QueueEntry["status"], queuedAt: number): QueueEntry => ({ id, status, queuedAt });

describe("statusForNew", () => {
  it("is IN while there is room, then WAITLIST", () => {
    expect(statusForNew(47, 48)).toBe("IN");
    expect(statusForNew(48, 48)).toBe("WAITLIST");
  });
});

describe("promotions", () => {
  const list = [e(1, "IN", 1), e(2, "IN", 2), e(3, "WAITLIST", 5), e(4, "WAITLIST", 3), e(5, "OUT", 0), e(6, "WAITLIST", 3)];
  it("promotes nobody when full", () => {
    expect(promotions(list, 2)).toEqual([]);
  });
  it("promotes in queue order, ties by id", () => {
    expect(promotions(list, 3)).toEqual([4]);
    expect(promotions(list, 4)).toEqual([4, 6]);
    expect(promotions(list, 10)).toEqual([4, 6, 3]);
  });
  it("handles an over-full list (admin forced someone in)", () => {
    expect(promotions([e(1, "IN", 1), e(2, "IN", 2), e(3, "WAITLIST", 3)], 1)).toEqual([]);
  });
});

describe("waitlistPlace", () => {
  it("counts only waiting entries in queue order", () => {
    const list = [e(1, "IN", 1), e(2, "WAITLIST", 9), e(3, "WAITLIST", 4)];
    expect(waitlistPlace(list, 3)).toBe(1);
    expect(waitlistPlace(list, 2)).toBe(2);
    expect(waitlistPlace(list, 1)).toBeUndefined();
  });
});

describe("registrationOpen", () => {
  const deadline = new Date("2026-12-05T19:00:00Z");
  it("is open before the deadline only while OPEN", () => {
    expect(registrationOpen({ status: "OPEN", regDeadline: deadline }, new Date("2026-12-05T18:59:00Z"))).toBe(true);
    expect(registrationOpen({ status: "OPEN", regDeadline: deadline }, new Date("2026-12-05T19:00:00Z"))).toBe(false);
    expect(registrationOpen({ status: "DRAFT", regDeadline: deadline }, new Date("2026-12-01T00:00:00Z"))).toBe(false);
  });
});
