/**
 * Weekly sign-up rules. Pure functions; the server applies the result in a transaction.
 *
 * - A new sign-up is IN while there is room (IN count < capacity), otherwise WAITLIST.
 * - When a place frees up (withdrawal, removal, capacity raised), the waitlist is
 *   promoted in queue order (earliest queuedAt first, then lowest id).
 * - Members change their own sign-up only while registration is open
 *   (status OPEN and before the deadline). Admins can act until teams are made.
 */

export type QueueEntry = { id: number; status: "IN" | "WAITLIST" | "OUT"; queuedAt: number };

export const statusForNew = (inCount: number, capacity: number): "IN" | "WAITLIST" =>
  inCount < capacity ? "IN" : "WAITLIST";

const byQueue = (a: QueueEntry, b: QueueEntry) => a.queuedAt - b.queuedAt || a.id - b.id;

/** Ids of WAITLIST entries that move to IN, in order. */
export function promotions(entries: QueueEntry[], capacity: number): number[] {
  const free = capacity - entries.filter((e) => e.status === "IN").length;
  if (free <= 0) return [];
  return entries
    .filter((e) => e.status === "WAITLIST")
    .sort(byQueue)
    .slice(0, free)
    .map((e) => e.id);
}

/** 1-based place on the waitlist, or undefined if not waiting. */
export function waitlistPlace(entries: QueueEntry[], id: number): number | undefined {
  const i = entries.filter((e) => e.status === "WAITLIST").sort(byQueue).findIndex((e) => e.id === id);
  return i < 0 ? undefined : i + 1;
}

export function registrationOpen(t: { status: string; regDeadline: Date }, now = new Date()) {
  return t.status === "OPEN" && now < t.regDeadline;
}

/** Admins may change the list until teams are generated (status leaves OPEN). */
export const adminCanEdit = (t: { status: string }) => t.status === "OPEN";
