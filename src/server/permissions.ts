import type { Role } from "@/db/schema";

const RANK: Record<Role, number> = { STANDARD: 0, LEAD: 1, ADMIN: 2 };

/** ADMIN can do everything LEAD can, LEAD everything STANDARD can. */
export function hasRole(role: Role, required: Role): boolean {
  return RANK[role] >= RANK[required];
}
