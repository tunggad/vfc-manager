import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const ROLES = ["ADMIN", "LEAD", "STANDARD"] as const;
export type Role = (typeof ROLES)[number];

export const MEMBER_STATUSES = ["INVITED", "ACTIVE", "INACTIVE"] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

const now = sql`(unixepoch())`;

export const members = sqliteTable("members", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  displayName: text("display_name").notNull(),
  role: text("role", { enum: ROLES }).notNull().default("STANDARD"),
  status: text("status", { enum: MEMBER_STATUSES }).notNull().default("INVITED"),
  username: text("username").unique(),
  passwordHash: text("password_hash"),
  locale: text("locale", { enum: ["vi", "de"] }).notNull().default("vi"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(now),
});

/** Access codes created by an ADMIN. Used for first sign-up and for password resets. */
export const inviteCodes = sqliteTable("invite_codes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  memberId: integer("member_id").notNull().references(() => members.id),
  codeHash: text("code_hash").notNull().unique(),
  createdBy: integer("created_by").references(() => members.id),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  usedAt: integer("used_at", { mode: "timestamp" }),
  revokedAt: integer("revoked_at", { mode: "timestamp" }),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(now),
});

/** id = sha256 of the session token stored in the cookie. */
export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  memberId: integer("member_id").notNull().references(() => members.id),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
});

export const auditLog = sqliteTable("audit_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  actorId: integer("actor_id").references(() => members.id),
  action: text("action").notNull(),
  payload: text("payload", { mode: "json" }),
  at: integer("at", { mode: "timestamp" }).notNull().default(now),
});

export type Member = typeof members.$inferSelect;
