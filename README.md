# VFC Manager

Team, tournament and season management for the VFC football group. Vietnamese and German.
The full plan and the decisions are in [PLAN.md](PLAN.md).

## Status
- **M0 done:** Next.js 15, TypeScript, Tailwind, SQLite + Drizzle, next-intl (`/vi`, `/de`), Vitest.
- **M1 done:** login, access codes (sign-up and password reset), roles ADMIN/LEAD/STANDARD, admin member management.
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
