# VFC Manager

Team, tournament and season management for the VFC football group. Vietnamese and German.
The full plan and the decisions are in [PLAN.md](PLAN.md).

## Status
- **M0 done:** Next.js 15, TypeScript, Tailwind, SQLite + Drizzle, next-intl (`/vi`, `/de`), Vitest.
- **M1 done:** login, access codes (sign-up and password reset), roles ADMIN/LEAD/STANDARD, admin member management.
- **M3 done:** anonymous skill ratings of other players (one per rater, can be updated or removed), social ratings (never shown, only for team morale), players list with rating progress.
- **M4 done:** seasons (admin starts/ends; one active at a time), the weekly tournament (date, time, place, registration deadline, player limit), sign-up and withdrawal until the deadline, waitlist with automatic move-up, guests (any member can bring one while registration is open; guests get no season points), admin edits to the list until teams are made.
- **M8 done:** player cards with your face: upload or camera photo with crop (profile page), "who I love" text → jersey of that footballer/club/nation (built-in list, or AI), otherwise a VFC kit (white/black or red/black, random per member), optional AI portrait in eFootball style via OpenRouter.
- **M7 done:** formations: automatic lineup per team (3-3-1, 3-2-2, 2-3-2, 3-1-2-1, 2-4-1, 4-2-1 or free), drag-and-drop / tap editor for the team's LEADs and admins (`/teams/[id]`), bench, public share link (`/f/[shareId]`).
- **M6 done (MVP: a full weekly cycle):** schedule with times when teams are published (1 or 2 pitches, single/double round robin, no back-to-back where possible), result entry for admins (`/admin/results`), live table (3/1/0, goal difference, goals, head-to-head) on the weekly page, closing with +2/+1 season points (admin decides ties for 1st/2nd with a note), reopen with reversal, public season leaderboard (`/leaderboard`) and a results page per tournament.
- **M5 done:** team generator for admins (`/admin/teams`): 3 balanced proposals (score, morale, positions, GK, LEAD, last week's teammates), tap-to-swap and move, position switch, team colors, save as draft (registration stays open) or publish (closes registration). Members see the published teams on the weekly page and their own team on the home page.
- **M2 done:** player profile (number, height, weight, max 2 positions), self-evaluation (FIELD and GK sets), total score per position (`src/domain/scoring.ts`), player card and players list.

## Develop
```bash
npm install
npm run create-admin -- "Your Name"   # prints a one-time access code
npm run dev                            # open http://localhost:3000/vi/join and redeem it
```

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm test` | Unit tests (Vitest) |
| `npm run typecheck` / `npm run lint` | Checks |
| `npm run db:generate` | Create a migration after changing `src/db/schema.ts` (applied automatically on start) |
| `npm run build && npm start` | Production build |

The database file is `./data/vfc.db` (set `DATABASE_PATH` to change it). `data/` is git-ignored.

**Test data:** `npm run seed-players -- --count 40 --register` creates 40 random players with profiles, self-evaluations, peer ratings and social ratings (friend groups), and signs them up for the open tournament. Give names instead of (or besides) `--count`, add `--password <pw>` to be able to log in as them, `--seed <n>` for repeatable data. `npm run seed-players -- --purge` deletes everything the script created. `--help` lists all options. It uses `DATABASE_PATH` like the app.

**HTTPS:** the login cookie is marked Secure when the browser comes over HTTPS (directly, or `X-Forwarded-Proto: https` from a reverse proxy) and plain over http, because browsers drop Secure cookies on http. `COOKIE_SECURE=true|false` overrides this. Use HTTPS in production (e.g. Caddy in front): over plain http, passwords and the session travel unencrypted.

**Time zone:** dates and times are entered and shown in `APP_TIMEZONE` (default `Europe/Berlin`), whatever the server's own time zone is.

**Rating secret:** ratings are stored under `HMAC(secret, member id)` instead of the member id. Set `RATING_SECRET` in production; without it a random secret is created in `data/rating-secret`. **Back it up together with the database**: if it is lost, members can no longer find and update their earlier ratings (their old ratings still count).

**AI player cards (optional):** copy `.env.example` to `.env.development.local` (dev) or `.env.production.local` / the server environment (production) and set `OPENROUTER_API_KEY`, and if you like `OPENROUTER_IMAGE_MODEL` and `OPENROUTER_TEXT_MODEL`. These files are gitignored — never commit a key. Restart the server after changing them. Without a key, cards show the member's photo on a drawn jersey. Uploaded photos are stored in `data/uploads` (`UPLOAD_DIR`); back them up with the database.
