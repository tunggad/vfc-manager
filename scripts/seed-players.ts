/**
 * Creates test players with random but coherent profiles, self-evaluations,
 * anonymous peer skill ratings and social ratings. Meant for testing team balancing (M5).
 *
 *   npm run seed-players -- "Nguyễn Văn An" "Trần Bình" …
 *   npm run seed-players -- --count 40 --register
 *   npm run seed-players -- --purge
 *
 * Run with `--help` for all options. Works on DATABASE_PATH (default ./data/vfc.db)
 * and uses the same rating secret as the app, so the ratings behave like real ones.
 */
import fs from "node:fs";
import { and, asc, eq, inArray, ne, or } from "drizzle-orm";
import { hash } from "@node-rs/argon2";
import { openDb } from "../src/db/open";
import {
  auditLog,
  inviteCodes,
  members,
  registrations,
  sessions,
  skillRatings,
  socialRatings,
  tournaments,
  SELF_KEY,
} from "../src/db/schema";
import { attrsOf, POSITIONS, requiredSets, type AttrSet, type Position } from "../src/domain/positions";
import { statusForNew } from "../src/domain/registration";
import { raterKey } from "../src/server/rater-key-core";

const SEED_ACTION = "seed.player";

const HELP = `Usage: npm run seed-players -- [options] [names…]

  names            Player names; quote names that contain spaces
  --count N        Also generate N random Vietnamese names
  --file PATH      Also read names from a file (one per line)
  --peers N        Peer skill ratings per player (default 5, raters are other seeded players)
  --social N       Social ratings each player gives (default 8)
  --register       Sign the players up for the current OPEN tournament (IN, then WAITLIST)
  --password PW    Let them log in: username = name without accents, this password
  --seed N         Random seed, for reproducible data
  --purge          Delete every player this script created, with their ratings and sign-ups
  --help           Show this help

Each player gets a hidden true level; positions, attributes, self-evaluation (with a
personal bias), peer ratings (with noise) and social ratings (friend groups) follow from it.`;

// ---------------------------------------------------------------------------
// Arguments

type Opts = {
  names: string[];
  count: number;
  peers: number;
  social: number;
  register: boolean;
  password?: string;
  seed: number;
  purge: boolean;
};

function parseArgs(argv: string[]): Opts {
  const o: Opts = { names: [], count: 0, peers: 5, social: 8, register: false, seed: Date.now() % 2 ** 31, purge: false };
  const num = (v: string | undefined, flag: string) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0) fail(`${flag} needs a whole number`);
    return n;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    switch (a) {
      case "--help":
      case "-h":
        console.log(HELP);
        process.exit(0);
      case "--count": o.count = num(argv[++i], a); break;
      case "--peers": o.peers = num(argv[++i], a); break;
      case "--social": o.social = num(argv[++i], a); break;
      case "--seed": o.seed = num(argv[++i], a); break;
      case "--register": o.register = true; break;
      case "--purge": o.purge = true; break;
      case "--password":
        o.password = argv[++i];
        if (!o.password || o.password.length < 8) fail("--password needs at least 8 characters");
        break;
      case "--file": {
        const file = argv[++i];
        if (!file || !fs.existsSync(file)) fail(`--file: cannot read ${file}`);
        o.names.push(...fs.readFileSync(file, "utf8").split(/\r?\n/));
        break;
      }
      default:
        if (a.startsWith("--")) fail(`Unknown option ${a}\n\n${HELP}`);
        o.names.push(a);
    }
  }
  o.names = o.names.map((n) => n.trim().replace(/\s+/g, " ")).filter(Boolean);
  for (const n of o.names) if (n.length < 2 || n.length > 40) fail(`Name must be 2–40 characters: "${n}"`);
  return o;
}

function fail(msg: string): never {
  console.error(msg);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Random helpers (seeded, so a run can be repeated)

function mulberry32(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let rand = Math.random;
const gauss = (mean = 0, sd = 1) => mean + sd * Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)]!;
const rating = (v: number) => clamp(Math.round(v), 1, 5);
function sample<T>(xs: readonly T[], n: number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a.slice(0, n);
}
function weighted<T extends string>(w: Record<T, number>, exclude?: T): T {
  const entries = (Object.entries(w) as [T, number][]).filter(([k]) => k !== exclude);
  let r = rand() * entries.reduce((s, [, v]) => s + v, 0);
  for (const [k, v] of entries) if ((r -= v) < 0) return k;
  return entries.at(-1)![0];
}

const FAMILY = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý"];
const MIDDLE = ["Văn", "Đức", "Minh", "Quang", "Hữu", "Thành", "Công", "Gia", "Anh", "Ngọc", "Xuân", "Tuấn"];
const GIVEN = ["An", "Bình", "Cường", "Dũng", "Duy", "Hải", "Hiếu", "Hoàng", "Hùng", "Huy", "Khang", "Khoa", "Kiên", "Long", "Lâm", "Nam", "Nghĩa", "Phong", "Phúc", "Quân", "Sơn", "Tài", "Thắng", "Thịnh", "Toàn", "Trí", "Trung", "Tú", "Việt", "Vinh"];

function randomNames(n: number, taken: Set<string>): string[] {
  const out: string[] = [];
  for (let tries = 0; out.length < n && tries < n * 50; tries++) {
    const name = `${pick(FAMILY)} ${pick(MIDDLE)} ${pick(GIVEN)}`;
    if (!taken.has(name)) {
      taken.add(name);
      out.push(name);
    }
  }
  return out;
}

const slug = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 20);

// ---------------------------------------------------------------------------
// Player model

// How often each position is the main / second position in an amateur group.
const MAIN: Record<Position, number> = { GK: 12, CB: 20, WING: 20, DMF: 14, AMF: 14, ST: 20 };
const SECOND: Record<Position, number> = { GK: 5, CB: 18, WING: 20, DMF: 20, AMF: 20, ST: 17 };

type Seeded = {
  id: number;
  name: string;
  positions: Position[];
  /** True attribute values (1–5, decimals) per set. */
  truth: Partial<Record<AttrSet, Record<string, number>>>;
  /** Over- or under-rates themselves by this much. */
  selfBias: number;
  /** Friend group, used for social ratings. */
  group: number;
};

function makeTruth(set: AttrSet, level: number, pos: Position[]) {
  const t: Record<string, number> = {};
  for (const a of attrsOf(set)) t[a] = gauss(level, 0.55);
  if (set === "FIELD") {
    // Position flavour: defenders defend, attackers attack.
    const tilt = (d: Record<string, number>) => {
      for (const [a, v] of Object.entries(d)) t[a] = t[a]! + v;
    };
    if (pos.includes("CB") || pos.includes("DMF")) tilt({ defAware: 0.6, offAware: -0.3, physical: 0.3 });
    if (pos.includes("ST") || pos.includes("AMF")) tilt({ offAware: 0.6, defAware: -0.4, skill: 0.3 });
    if (pos.includes("WING")) tilt({ speed: 0.6, stamina: 0.3 });
  }
  for (const a of Object.keys(t)) t[a] = clamp(t[a]!, 1, 5);
  return t;
}

// ---------------------------------------------------------------------------

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  rand = mulberry32(opts.seed);
  const dbPath = process.env.DATABASE_PATH ?? "./data/vfc.db";
  const db = openDb(dbPath);
  console.log(`Database: ${dbPath}`);

  const seededIds = () =>
    db
      .select({ payload: auditLog.payload })
      .from(auditLog)
      .where(eq(auditLog.action, SEED_ACTION))
      .all()
      .map((r) => (r.payload as { memberId: number }).memberId);

  if (opts.purge) {
    const ids = seededIds().filter((id) => db.select({ id: members.id }).from(members).where(eq(members.id, id)).get());
    if (ids.length === 0) return console.log("No seeded players to delete.");
    const keys = ids.map(raterKey);
    db.transaction((tx) => {
      tx.delete(skillRatings).where(or(inArray(skillRatings.rateeId, ids), inArray(skillRatings.raterKey, keys))).run();
      tx.delete(socialRatings).where(or(inArray(socialRatings.rateeId, ids), inArray(socialRatings.raterKey, keys))).run();
      tx.delete(registrations).where(or(inArray(registrations.memberId, ids), inArray(registrations.invitedBy, ids))).run();
      tx.update(registrations).set({ removedBy: null }).where(inArray(registrations.removedBy, ids)).run();
      tx.delete(sessions).where(inArray(sessions.memberId, ids)).run();
      tx.delete(inviteCodes).where(inArray(inviteCodes.memberId, ids)).run();
      tx.update(auditLog).set({ actorId: null }).where(inArray(auditLog.actorId, ids)).run();
      tx.delete(members).where(inArray(members.id, ids)).run();
      tx.delete(auditLog).where(eq(auditLog.action, SEED_ACTION)).run();
    });
    return console.log(`Deleted ${ids.length} seeded players and their ratings and sign-ups.`);
  }

  const existingNames = new Set(db.select({ n: members.displayName }).from(members).all().map((r) => r.n));
  const names = [...opts.names, ...randomNames(opts.count, new Set([...existingNames, ...opts.names]))];
  if (names.length === 0) fail(`No names given.\n\n${HELP}`);
  const dupes = names.filter((n) => existingNames.has(n));
  if (dupes.length) console.warn(`Note: these names already exist and will be added again: ${dupes.join(", ")}`);

  const usedNumbers = new Set(db.select({ n: members.shirtNumber }).from(members).all().map((r) => r.n));
  const usedUsernames = new Set(db.select({ u: members.username }).from(members).all().map((r) => r.u));
  const passwordHash = opts.password ? await hash(opts.password) : null;
  const groups = Math.max(2, Math.round(names.length / 8));

  const players: Seeded[] = [];
  const logins: string[] = [];

  db.transaction((tx) => {
    // 1. Members with profile and self-evaluation
    for (const name of names) {
      const p1 = weighted(MAIN);
      const p2 = rand() < 0.6 ? weighted(SECOND, p1) : undefined;
      const positions = p2 ? [p1, p2] : [p1];
      const level = clamp(gauss(3, 0.7), 1.4, 4.8);
      const truth: Seeded["truth"] = {};
      for (const set of requiredSets(positions)) {
        // A GK who mainly plays in the field is a weaker keeper, and vice versa.
        const own = set === "GK" ? p1 === "GK" : p1 !== "GK";
        truth[set] = makeTruth(set, own ? level : level - 0.8, positions);
      }
      let shirtNumber: number | null = null;
      for (let i = 0; i < 200 && shirtNumber === null; i++) {
        const n = int(1, 99);
        if (!usedNumbers.has(n)) shirtNumber = n;
      }
      usedNumbers.add(shirtNumber);
      let username: string | null = null;
      if (passwordHash) {
        const base = slug(name).length >= 3 ? slug(name) : `player.${slug(name)}`;
        username = base;
        for (let i = 2; usedUsernames.has(username); i++) username = `${base.slice(0, 17)}${i}`;
        usedUsernames.add(username);
        logins.push(`${username}  (${name})`);
      }
      const m = tx
        .insert(members)
        .values({
          displayName: name,
          status: "ACTIVE",
          username,
          passwordHash,
          shirtNumber,
          heightCm: Math.round(clamp(gauss(172, 6), 155, 195)),
          weightKg: Math.round(clamp(gauss(70, 8), 50, 100)),
          position1: p1,
          position2: p2 ?? null,
        })
        .returning({ id: members.id })
        .get();
      tx.insert(auditLog).values({ action: SEED_ACTION, payload: { memberId: m.id } }).run();
      const player: Seeded = { id: m.id, name, positions, truth, selfBias: gauss(0.3, 0.4), group: int(0, groups - 1) };
      players.push(player);

      for (const [set, t] of Object.entries(truth) as [AttrSet, Record<string, number>][]) {
        const values = Object.fromEntries(Object.entries(t).map(([a, v]) => [a, rating(v + player.selfBias)]));
        tx.insert(skillRatings).values({ rateeId: m.id, raterKey: SELF_KEY, attrSet: set, ...values }).run();
      }
    }

    // 2. Peer skill ratings: true value + noise, from distinct other seeded players
    let peerCount = 0;
    for (const p of players) {
      const raters = sample(players.filter((r) => r.id !== p.id), opts.peers);
      for (const r of raters) {
        const harsh = gauss(0, 0.3); // some raters are stricter than others
        for (const [set, t] of Object.entries(p.truth) as [AttrSet, Record<string, number>][]) {
          const values = Object.fromEntries(Object.entries(t).map(([a, v]) => [a, rating(gauss(v + harsh, 0.6))]));
          tx.insert(skillRatings).values({ rateeId: p.id, raterKey: raterKey(r.id), attrSet: set, ...values }).run();
        }
        peerCount++;
      }
    }

    // 3. Social ratings: friends like each other, a few pairs do not get along
    let socialCount = 0;
    for (const p of players) {
      for (const q of sample(players.filter((x) => x.id !== p.id), opts.social)) {
        const friends = p.group === q.group;
        let v = rating(gauss(friends ? 4.4 : 3.2, 0.7));
        if (rand() < 0.05) v = int(1, 2);
        tx.insert(socialRatings).values({ rateeId: q.id, raterKey: raterKey(p.id), value: v }).run();
        socialCount++;
      }
    }

    // 4. Optional sign-up for the current tournament
    if (opts.register) {
      const t = tx.select().from(tournaments).where(ne(tournaments.status, "CLOSED")).orderBy(asc(tournaments.startsAt)).get();
      if (!t || t.status !== "OPEN") {
        console.warn("--register: there is no OPEN tournament; players were not signed up.");
      } else {
        let inCount = tx
          .select({ id: registrations.id })
          .from(registrations)
          .where(and(eq(registrations.tournamentId, t.id), eq(registrations.status, "IN")))
          .all().length;
        const base = Date.now();
        let waiting = 0;
        players.forEach((p, i) => {
          const status = statusForNew(inCount, t.maxPlayers);
          if (status === "IN") inCount++;
          else waiting++;
          const at = new Date(base + i);
          tx.insert(registrations).values({ tournamentId: t.id, memberId: p.id, status, queuedAt: at, updatedAt: at }).run();
        });
        console.log(`Signed up ${players.length} players for the tournament (${waiting} on the waitlist).`);
      }
    }

    console.log(`Created ${players.length} players, ${peerCount} peer ratings, ${socialCount} social ratings (seed ${opts.seed}).`);
  });

  const byPos = Object.fromEntries(POSITIONS.map((p) => [p, players.filter((x) => x.positions[0] === p).length]));
  console.log("Main positions:", Object.entries(byPos).map(([p, n]) => `${p} ${n}`).join(" · "));
  if (logins.length) console.log(`Logins (password: the one you gave):\n  ${logins.join("\n  ")}`);
  console.log("Remove them again with: npm run seed-players -- --purge");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
