/**
 * Bootstraps the first ADMIN and prints an access code.
 * Usage: npm run create-admin -- "Display Name"
 */
import { openDb } from "../src/db/open";
import { auditLog, inviteCodes, members } from "../src/db/schema";
import { generateInviteCode, hashInviteCode, inviteExpiry } from "../src/server/invite";

const name = process.argv[2]?.trim();
if (!name) {
  console.error('Usage: npm run create-admin -- "Display Name"');
  process.exit(1);
}

const db = openDb();
const code = generateInviteCode();
const expiresAt = inviteExpiry();
db.transaction((tx) => {
  const m = tx.insert(members).values({ displayName: name, role: "ADMIN" }).returning().get();
  tx.insert(inviteCodes).values({ memberId: m.id, codeHash: hashInviteCode(code), expiresAt }).run();
  tx.insert(auditLog).values({ action: "admin.bootstrap", payload: { memberId: m.id } }).run();
});
console.log(`ADMIN "${name}" created.`);
console.log(`Access code: ${code}  (valid until ${expiresAt.toISOString().slice(0, 10)})`);
console.log("Open /join in the app and redeem it to set your username and password.");
