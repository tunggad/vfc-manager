import "server-only";
import { and, count, eq, gte } from "drizzle-orm";
import { getDb } from "@/db/client";
import { auditLog } from "@/db/schema";
import { weekStart } from "@/domain/time";
import { APP_TZ } from "./tournaments";

/** AI card portraits a member may get per calendar week (Monday–Sunday, app time zone). */
export const ART_PER_WEEK = 2;
export const ART_ACTION = "card.art";

/** Successful AI portraits of this week; failed attempts don't count. */
export function artQuota(memberId: number, now = new Date()) {
  const used =
    getDb()
      .select({ n: count() })
      .from(auditLog)
      .where(and(eq(auditLog.actorId, memberId), eq(auditLog.action, ART_ACTION), gte(auditLog.at, weekStart(now, APP_TZ))))
      .get()?.n ?? 0;
  return { used, left: Math.max(0, ART_PER_WEEK - used), limit: ART_PER_WEEK };
}
