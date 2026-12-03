/** Rater-key logic without the "server-only" guard, so scripts (tsx) can use it. App code imports ./rater-key. */
import { createHmac, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

let secret: string | undefined;

/**
 * Secret for rater keys. Production: set RATING_SECRET. Otherwise a random secret is
 * created next to the database file. Back it up with the database: without it,
 * members can no longer find (and update) their earlier ratings.
 */
function getSecret(): string {
  if (secret) return secret;
  if (process.env.RATING_SECRET) return (secret = process.env.RATING_SECRET);
  const dbFile = process.env.DATABASE_PATH ?? "./data/vfc.db";
  const file = path.join(path.dirname(dbFile), "rating-secret");
  if (!fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600, flag: "wx" });
  }
  return (secret = fs.readFileSync(file, "utf8").trim());
}

/** Stored instead of the rater's id, so the database does not show who rated whom. */
export function raterKey(memberId: number): string {
  return createHmac("sha256", getSecret()).update(`rater:${memberId}`).digest("hex");
}
