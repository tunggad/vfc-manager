import type { Jersey } from "@/domain/jersey";
import { sql } from "drizzle-orm";
import { integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { ATTR_SETS, POSITIONS } from "@/domain/positions";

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
  shirtNumber: integer("shirt_number"),
  heightCm: integer("height_cm"),
  weightKg: integer("weight_kg"),
  /** Primary position; null until the member fills in the profile. */
  position1: text("position1", { enum: POSITIONS }),
  /** Optional second position (never equal to position1). */
  position2: text("position2", { enum: POSITIONS }),
  /** Cropped face photo (file name in the upload folder), M8. */
  avatarFile: text("avatar_file"),
  /** Free text: which footballer, club or nation the member loves. */
  loveText: text("love_text"),
  /** Jersey found for loveText (JSON of domain/jersey Jersey), null = VFC kit. */
  jersey: text("jersey", { mode: "json" }).$type<Jersey>(),
  /** VFC kit used without a jersey: white/black or red/black, picked at random for each member. */
  vfcKit: text("vfc_kit", { enum: ["white", "red"] })
    .notNull()
    .default("white")
    .$defaultFn(() => (Math.random() < 0.5 ? "white" : "red")),
  /** AI-drawn card portrait (file name), null = drawn by the app. */
  cardArtFile: text("card_art_file"),
  cardArtAt: integer("card_art_at", { mode: "timestamp" }),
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

/**
 * One rating of one attribute set (FIELD or GK) of a player.
 * rater_key = "self" for the self-evaluation, otherwise HMAC(secret, rater id),
 * so the table does not show who rated whom.
 */
export const skillRatings = sqliteTable(
  "skill_ratings",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    rateeId: integer("ratee_id").notNull().references(() => members.id),
    raterKey: text("rater_key").notNull(),
    attrSet: text("attr_set", { enum: ATTR_SETS }).notNull(),
    // FIELD set: the six outfield attributes. GK set: only the three goalkeeping ones.
    skill: real("skill"),
    speed: real("speed"),
    physical: real("physical"),
    stamina: real("stamina"),
    defAware: real("def_aware"),
    offAware: real("off_aware"),
    gkSkill: real("gk_skill"),
    footSkill: real("foot_skill"),
    defMgmt: real("def_mgmt"),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().default(now),
  },
  (t) => [uniqueIndex("skill_ratings_unique").on(t.rateeId, t.raterKey, t.attrSet)],
);

export const SELF_KEY = "self";
export type SkillRating = typeof skillRatings.$inferSelect;

/**
 * How much a member likes playing with another member (1–5).
 * Never shown to anyone; used only for team morale. rater_key as in skill_ratings.
 */
export const socialRatings = sqliteTable(
  "social_ratings",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    rateeId: integer("ratee_id").notNull().references(() => members.id),
    raterKey: text("rater_key").notNull(),
    value: integer("value").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().default(now),
  },
  (t) => [uniqueIndex("social_ratings_unique").on(t.rateeId, t.raterKey)],
);

// ---------------------------------------------------------------------------
// Seasons, weekly tournaments and registrations (M4)

export const SEASON_STATUSES = ["ACTIVE", "CLOSED"] as const;
export const TOURNAMENT_STATUSES = ["OPEN", "DRAFT", "PUBLISHED", "LIVE", "CLOSED"] as const;
export type TournamentStatus = (typeof TOURNAMENT_STATUSES)[number];
export const REGISTRATION_STATUSES = ["IN", "WAITLIST", "OUT"] as const;
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

/** At most one season is ACTIVE at a time. Dates are local calendar dates (YYYY-MM-DD). */
export const seasons = sqliteTable("seasons", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date"),
  status: text("status", { enum: SEASON_STATUSES }).notNull().default("ACTIVE"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(now),
});

/** One weekly round-robin. At most one tournament that is not CLOSED at a time. */
export const tournaments = sqliteTable("tournaments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  seasonId: integer("season_id").notNull().references(() => seasons.id),
  startsAt: integer("starts_at", { mode: "timestamp" }).notNull(),
  /** When playing ends (same day). Null for tournaments created before this field existed. */
  endsAt: integer("ends_at", { mode: "timestamp" }),
  regDeadline: integer("reg_deadline", { mode: "timestamp" }).notNull(),
  location: text("location"),
  maxPlayers: integer("max_players").notNull().default(48),
  status: text("status", { enum: TOURNAMENT_STATUSES }).notNull().default("OPEN"),
  numTeams: integer("num_teams"),
  /** { schedule: ScheduleSettings } — see domain/schedule. */
  settings: text("settings", { mode: "json" }),
  /** Admin's note when a tie for 1st or 2nd place had to be decided (shown with the final table). */
  rankNote: text("rank_note"),
  closedAt: integer("closed_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(now),
});

export type Tournament = typeof tournaments.$inferSelect;

/**
 * A member or a guest signed up for a tournament.
 * Guests have member_id = null and a name, position and estimated level (1–10).
 * queued_at decides the order of the waitlist; re-registering after withdrawing
 * puts you at the end again.
 */
export const registrations = sqliteTable(
  "registrations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    tournamentId: integer("tournament_id").notNull().references(() => tournaments.id, { onDelete: "cascade" }),
    memberId: integer("member_id").references(() => members.id),
    guestName: text("guest_name"),
    guestPosition: text("guest_position", { enum: POSITIONS }),
    guestLevel: real("guest_level"),
    invitedBy: integer("invited_by").references(() => members.id),
    status: text("status", { enum: REGISTRATION_STATUSES }).notNull(),
    /** Set when an admin removed this entry (status OUT); shown to all members. Cleared on re-registration. */
    removedReason: text("removed_reason"),
    removedBy: integer("removed_by").references(() => members.id),
    removedAt: integer("removed_at", { mode: "timestamp_ms" }),
    /**
     * "Play together" wish: entries with the same value want to be in one team. The value is
     * the id of one entry of the group. Cleared when the entry leaves the list.
     */
    togetherGroup: integer("together_group"),
    queuedAt: integer("queued_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  // SQLite treats NULLs as distinct, so any number of guests is allowed.
  (t) => [uniqueIndex("registrations_member_unique").on(t.tournamentId, t.memberId)],
);

export type Registration = typeof registrations.$inferSelect;

// ---------------------------------------------------------------------------
// Teams of a tournament (M5)

export const TEAM_COLORS = ["green", "white", "black", "blue", "pink", "red", "orange"] as const;
export type TeamColor = (typeof TEAM_COLORS)[number];

/**
 * A team of one tournament. Power, average score and morale are a snapshot taken
 * when the teams were saved, so later rating changes do not rewrite history.
 * Members see teams only once the tournament is PUBLISHED.
 */
export const teams = sqliteTable("teams", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  tournamentId: integer("tournament_id").notNull().references(() => tournaments.id, { onDelete: "cascade" }),
  /** 0-based order in which teams are listed. */
  idx: integer("idx").notNull(),
  color: text("color", { enum: TEAM_COLORS }).notNull(),
  power: real("power").notNull(),
  avgTotal: real("avg_total").notNull(),
  /** Admin-only. Null when the team has fewer than 4 players. */
  morale: real("morale"),
  /** Defensive / offensive strength, scaled to 8 players. */
  defense: real("defense"),
  offense: real("offense"),
  /** Final place, set when the tournament is closed (1 = winner, 2 = runner-up). */
  finalRank: integer("final_rank"),
  /** Saved lineup (domain/formation Lineup as JSON); null = show the automatic proposal. */
  formation: text("formation", { mode: "json" }),
  /** Increases with every save, so two editors cannot overwrite each other unnoticed. */
  formationVersion: integer("formation_version").notNull().default(0),
  formationBy: integer("formation_by").references(() => members.id),
  formationAt: integer("formation_at", { mode: "timestamp_ms" }),
  /** Random id for the public share link /f/{shareId}. */
  shareId: text("share_id").unique(),
  /** Who confirmed the real players of the team (after all its matches), and when. */
  attendanceBy: integer("attendance_by").references(() => members.id),
  attendanceAt: integer("attendance_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(now),
});

export const teamPlayers = sqliteTable(
  "team_players",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    registrationId: integer("registration_id").notNull().references(() => registrations.id, { onDelete: "cascade" }),
    /** Null for guests. */
    memberId: integer("member_id").references(() => members.id),
    position: text("position", { enum: POSITIONS }).notNull(),
    /** Score at the assigned position when the team was saved. */
    scoreSnapshot: real("score_snapshot").notNull(),
    /** Did not show up (set by the team's LEAD or an admin after the matches). Gets no points. */
    absent: integer("absent", { mode: "boolean" }).notNull().default(false),
  },
  (t) => [uniqueIndex("team_players_registration_unique").on(t.registrationId)],
);

export type Team = typeof teams.$inferSelect;
export type TeamPlayer = typeof teamPlayers.$inferSelect;

// ---------------------------------------------------------------------------
// Matches, results and season points (M6)

/**
 * One match of the round robin. Created when the teams are published (and again when the
 * schedule settings change). Goals are null until the result is entered.
 */
export const matches = sqliteTable("matches", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  tournamentId: integer("tournament_id").notNull().references(() => tournaments.id, { onDelete: "cascade" }),
  /** 0-based time slot; matches in one slot run at the same time on different pitches. */
  slot: integer("slot").notNull(),
  /** 0-based pitch. */
  pitch: integer("pitch").notNull().default(0),
  leg: integer("leg").notNull().default(1),
  startsAt: integer("starts_at", { mode: "timestamp_ms" }).notNull(),
  homeTeamId: integer("home_team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  awayTeamId: integer("away_team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
  homeGoals: integer("home_goals"),
  awayGoals: integer("away_goals"),
  enteredBy: integer("entered_by").references(() => members.id),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
});

export type Match = typeof matches.$inferSelect;

export const LEDGER_REASONS = ["WIN", "RUNNER_UP", "REVERSAL"] as const;

/**
 * Season points. Append-only: closing a tournament adds +2 / +1 rows, reopening adds
 * reversal rows. A member's season points are the sum of their rows.
 */
export const pointsLedger = sqliteTable("points_ledger", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  seasonId: integer("season_id").notNull().references(() => seasons.id),
  tournamentId: integer("tournament_id").notNull().references(() => tournaments.id),
  memberId: integer("member_id").notNull().references(() => members.id),
  points: integer("points").notNull(),
  reason: text("reason", { enum: LEDGER_REASONS }).notNull(),
  createdBy: integer("created_by").references(() => members.id),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(now),
});

/**
 * Members who played for a team without being in it (not registered, or moved from another
 * team). Added by the team's LEAD or an admin; they get the team's points like everyone else.
 */
export const teamExtras = sqliteTable(
  "team_extras",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    teamId: integer("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
    memberId: integer("member_id").notNull().references(() => members.id),
    addedBy: integer("added_by").references(() => members.id),
    createdAt: integer("created_at", { mode: "timestamp" }).notNull().default(now),
  },
  (t) => [uniqueIndex("team_extras_unique").on(t.teamId, t.memberId)],
);
