# VFC Manager — Build Plan

Web app for the VFC amateur football group. It covers member profiles and eFootball-style player cards, skill and social ratings, balanced team generation for the weekly round-robin, fixtures and results, formations, and the season points table.
Languages: **Vietnamese (vi)** and **German (de)**. Works on phones and desktop screens.

---

## 1. Tech stack

| Concern | Choice | Why |
|---|---|---|
| Framework | **Next.js 15 (App Router) + React 19 + TypeScript** | One codebase for UI and API (server actions/route handlers). Built-in OG-image generation for shareable cards. |
| Database | **SQLite (better-sqlite3) + Drizzle ORM** | A simple database: one file on your server. Typed schema and migrations. Can move to Postgres later without rewriting the queries. |
| Validation | **Zod** | One schema shared by forms and server. |
| UI | **Tailwind CSS + shadcn/ui** | Fast to build responsive, mobile-first screens. |
| Drag & drop | **dnd-kit** | Supports touch, so it works for the formation editor on phones. |
| i18n | **next-intl** | `/vi/...` and `/de/...` routes; language saved per user. |
| Auth | Own session cookies + **argon2** password hashes + admin invite codes | Small closed group, so no third-party auth is needed. |
| Images | Avatar crop: **react-easy-crop**. Background removal in the browser: **MediaPipe Selfie Segmentation** (Apache-2.0). Storage: a folder on the server (`/data/uploads`). | Free, private, and no AGPL licence (`@imgly/background-removal` is AGPL, so it is avoided). |
| Share images | **@vercel/og (satori)** server-side PNG, plus **html-to-image** for client-side download, plus the **Web Share API** | Link previews in Zalo, WhatsApp and Facebook, and "Share" on mobile. |
| Tests | **Vitest** (domain logic) + **Playwright** (main flows) | |
| Hosting | **Own server:** Docker Compose with the Next.js app (standalone build) + **Caddy** (automatic HTTPS). The SQLite file and uploads live in a `/data` volume. **Litestream** streams the database to off-site backup storage; uploads get a nightly rsync/restic backup. | Decided: own server. |

All football logic (scoring, morale, balancing, scheduling, standings, formation) goes in a **pure TypeScript `domain/` folder** with no database or UI code. It is unit-tested on its own.

---

## 2. Roles & permissions

| Action | STANDARD | LEAD | ADMIN |
|---|:-:|:-:|:-:|
| Edit own profile, self-evaluation and avatar/card | ✓ | ✓ | ✓ |
| Rate skills and social score of other players (anonymous) | ✓ | ✓ | ✓ |
| Register or withdraw for the weekly tournament | ✓ | ✓ | ✓ |
| View teams, formations, fixtures, results | ✓ | ✓ | ✓ |
| Edit formation of **own team** (any LEAD on that team that week) | | ✓ | ✓ |
| Generate, adjust and publish teams | | | ✓ |
| Enter match results; close or reopen a tournament | | | ✓ |
| Start/end a season; add members; create invite codes; grant roles | | | ✓ |
| Edit scoring weights and settings | | | ✓ |

Public without login: the **season leaderboard**, the **weekly page** (list, teams, matches, table), **team formations**, **closed tournaments**, the **player list and player pages** (names, numbers, positions, scores, attributes), shared **player cards** and shared **formations**. Visitors cannot act (register, rate, edit) and never see **height, weight, the face photo or the AI portrait** (`publicPlayer` in `server/players.ts`; `/api/media` refuses them too); the drawn card shows initials in the jersey. Removal reasons on the weekly page are members-only.

**Decided:** LEAD is a permanent role. A weekly team can have one or several LEAD players, and **every LEAD on a team can edit that team's formation** that week. The balancer tries to give each team at least one LEAD (a soft goal, see Section 4). If a team ends up with no LEAD, only admins can edit its formation. Formation saves use a version number, so if two LEADs edit at the same time, the second save is told to reload instead of silently overwriting.

---

## 3. Domain rules & formulas

### 3.1 Positions & attribute sets
- Positions: `GK, CB, LW/RW, DMF, AMF, ST`. Each player picks **1–2** of them, one primary and one optional secondary.
- **FIELD attribute set**: skill, speed, physical, stamina, defensive awareness, offensive awareness.
- **GK attribute set**: only **gk-skill, foot-skill, defensive-management**. The outfield attributes are not relevant for the goalkeeper role.
- A player who picks GK and a field position has **two attribute sets** (FIELD and GK), each rated separately. A GK-only player has only the GK set.
- All attributes use a scale of 1–5. **Social score is not an attribute.** It is never part of the total score and cannot be self-evaluated.

### 3.2 Effective attribute value (self + peers)
For each player, set and attribute:

```
value = (W_self · self + Σ peer_i) / (W_self + n_peers)
```
- `W_self` = 2 (decided): the self-evaluation counts like two peer ratings.
- When `n_peers ≥ 5`, the single highest and lowest peer rating are dropped (trimmed mean). This reduces trolling and friends inflating each other.
- With fewer than 3 peer ratings the card shows a **"provisional"** badge.
- **Decided:** ADMIN ratings count exactly like any other peer rating. No starting scores are imported from the old jury; everyone starts from their self-evaluation.

### 3.3 Total score (1–10) per position
Weights per position (admin-editable; each column sums to 1):

| Attribute | CB | LW/RW | DMF | AMF | ST | GK |
|---|---|---|---|---|---|---|
| skill | .10 | .20 | .15 | .25 | .20 | – |
| speed | .15 | .25 | .10 | .15 | .20 | – |
| physical | .20 | .10 | .20 | .10 | .15 | – |
| stamina | .10 | .20 | .20 | .15 | .10 | – |
| def. awareness | .35 | .05 | .25 | .05 | .05 | – |
| off. awareness | .10 | .20 | .10 | .30 | .30 | – |
| **gk-skill** | | | | | | **.60** |
| foot-skill | | | | | | .15 |
| def. management | | | | | | .25 |

```
avg5  = Σ weight_a · value_a          (1..5)
total = round(1 + 9 · (avg5 − 1) / 4, 1)   (1.0..10.0)
```
The card shows the **primary position score** in large type and the secondary position score in small type. The balancer uses the score of the position the player is actually given that week.
(An "equal weights" option is available if the group prefers a simple average.)

### 3.4 Social score
- Each player can give any other player **one** social rating (1–5) and update it later. Received ratings are not shown with the rater's name.
- A player's social score = average of the ratings received, or **3** if there are none.
- **Visibility (decided): nobody sees any social score** — not the player, not admins, not on cards, not in any API. Social ratings are used **only** to calculate team morale.
- A member only sees which value *they themselves* gave someone, so they can change it.
- Team morale is a blend of many pairs (56 for a team of 8), so it does not reveal any single rating. **It is shown to everyone (decided, changed from admin-only):** in the team generator and on the weekly page's team cards, rounded to one decimal and only for teams of 4 or more. Individual social scores stay hidden.

### 3.5 Team morale & team power
Only ratings **between members of the same team** count:
```
M        = (Σ given s(i→j) + 3·k) / (number of given s(i→j) + k)          (i≠j in team; k = 6)
morale10 = 1 + 9 · (M − 1) / 4                                            (1..10)
Power    = 3/4 · Σ total_i  +  1/4 · n · morale10
```
**k = 6 (decided):** only ratings that were actually given count, plus k imaginary neutral ratings (3). A team with few ratings stays near 5.5, a single rating cannot swing it, and a group that really rates each other highly counts clearly (e.g. 3 players rating each other 5 in a team of 8: morale 7.75, strength +4.5; everyone in a team of 8: ≈ 9.6, strength +8). Earlier version: missing pairs counted as 3, which diluted real ratings to almost nothing. "Play together" pairs count as given ratings of 5.
Morale is multiplied by `n` so both parts are on the same scale. The formula is the same as `n · (0.75·avgTotal + 0.25·morale10)`.
If team sizes differ (e.g. 9 vs 8 players), power is compared after scaling to 8 players: `Power · 8 / n`.

### 3.6 Anonymity
- Rating tables store `rater_key = HMAC(server_secret, rater_id)`, not the raw user ID. The server can still find "your existing rating" so it can update it, and can still work out morale inside a team. Someone browsing the database cannot directly see who rated whom.
- APIs only return aggregates and never raw ratings of others.
- **Decided:** the attribute radar always shows the combined values (one decimal). Trade-off accepted: while a player has only 1–2 ratings from others, they can work out roughly what those raters gave, using their own self-evaluation.
- Remaining limit: someone who watches a player's total score before and after one new rating can still estimate that rating. This is accepted, since only totals are visible.

---

## 4. Team balancing algorithm

**Input:** confirmed participants, number of teams `k` (4–6), current scores and social ratings.

**Suggested k** (admin can override): 30–37 players → 4 teams, 38–45 → 5, 46–54 → 6. Team sizes differ by at most 1. The app warns if a team would have fewer than 7 players.

Position groups used for balancing: `GK | DEF (CB) | WIDE (LW/RW) | MID (DMF, AMF) | ATT (ST)`.

```
1. Goalkeepers
   - GK pool = players with GK as a position, sorted by GK score.
   - Assign the top k by snake order (1→k, k→1) so every team has one GK.
   - Extra GK-capable players with a field position go into the field pool.
     GK-only extras become a 2nd GK / sub.
   - If there are fewer GKs than teams, those teams are flagged as "rotating GK".

2. Initial field draft
   - Sort field players by score (primary position), then snake-draft them.
   - Respect group quotas: each team gets ≈ count_group / k of each group.

3. Optimisation (local search / simulated annealing, ~5,000 iterations)
   Moves: swap two players between teams | move one player (if sizes allow)
          | switch a player to their secondary position
   Cost = α · stddev(Power_t)                       // strength + morale balance
        + β · Σ_group Σ_t |count_{g,t} − mean_g|      // position spread
        + γ · (teams without a GK)
        + δ · (pairs who were also teammates last week) // optional variety
        + ε · (teams without a LEAD)                    // soft goal
   Defaults: α=1, β=2, γ=10, δ=0.2, ε=3 (admin-editable)

4. Run 20 restarts with different seeds and return the **3 best distinct proposals**,
   each with Power, avgTotal, morale and the position spread for every team.
```
- Admin chooses one proposal, can swap players by hand (the numbers update live), sets team colors, then **publishes**.
- Optional constraints: "pin player to team", and "keep A and B apart / together".
- Runs in < 100 ms for 50 players, so it can run on the server or in the browser. Results are reproducible with the same seed.
- **Score snapshot:** at publish time, each player's score, position and morale are saved on the team record, so later rating changes do not rewrite history.

Team colors: `green, white, black, blue, pink, red, orange`. The admin picks k of them; default order is the order listed.

### Built in M5
- `domain/balancer.ts` follows the steps above, plus one extra cost term: **ζ = 0.3 per player on their secondary position**, so position switches happen only when they fix the spread. Players without a score for a position count with their best known score, else 5; guests count with their estimated level and as neutral (3) in morale.
- Defaults: 20 restarts × 5,000 iterations, a proposal must differ from the others by at least 3 players. About 0.1–0.3 s for 48 players on the server.
- Social ratings never leave the server. The generator page gets proposals and per-team stats only; morale is shown (rounded) for teams of 4 or more.
- Status flow: **OPEN** → save draft (status stays OPEN: registration stays open, members don't see the draft) → publish → **PUBLISHED** (registration closed, everyone sees the teams). "Hide teams" goes back to OPEN and keeps the teams as a draft; registration is open again until the deadline. A published tournament can be republished but not saved as a draft. When the list has changed, the generator drops players who left and puts new ones under "Unassigned"; saving needs every player in a team. (DRAFT is no longer set; older DRAFT tournaments can be reopened.)
- Editing teams: drag and drop (dnd-kit; mouse, long press on phones, keyboard via the ⠿ handle). Drop on a player of another team to swap, on a team to move, on the bottom bar (or the "Unassigned" box) to take a player out. Tap one player, then another, still swaps.
- Team cards show one compact row of metric tiles: **strength** (per 8 players, the balancing target) as the big highlighted tile, then team spirit (admins only), defense and attack as small tiles; each with the difference to the average of all teams.
- Team cards show **team spirit** highlighted (admins only: value, word good/normal/low, a 1–10 bar with the neutral 5.5 marked) and **defense / attack** (everyone): per player 1–10 from the combined attributes, summed and scaled to 8 players, with the difference to the average of all teams. Field: defense = .50 def. awareness + .25 physical + .15 stamina + .10 speed; attack = .45 off. awareness + .35 skill + .20 speed. GK: defense = .60 gk-skill + .40 def. management; attack = foot-skill. Guests count with their level. Saved with the teams (snapshot). Not part of the balancer cost yet.
- The "no LEAD" warning is shown only when there are at least as many LEADs as teams; otherwise one note says how many LEADs there are.
- **Play together wishes** (weekly page): a registered member picks other registered players (members or guests) they want to be in one team with; groups have at most 4 players. Members change their own group (add someone, leave, take out their own guest) while registration is open; admins join or split anyone while the list is editable (status OPEN, also after the deadline). Leaving the list (withdraw/removal) leaves the group; a group of one is dissolved. Everyone sees the groups: overview above the list, a letter chip (🔗 A) and a colored left border on each row. In the balancer, players of a group count as rating each other 5 (social) for this tournament, the first draft places each group in one team (at most one keeper per group), and splitting costs **η = 1000 per pair**, so **groups always stay together (decided), even if a team then has no goalkeeper**. The **admin has the final say**: in the team builder they can split a group by hand (drag and drop) and still save/publish; the builder then shows which groups are split.
- Not built yet: pinning a player to a team and "keep A and B apart / together".

---

## 5. Round-robin schedule

- **Circle method** creates all pairings: 4 teams → 6 matches, 5 → 10 (one team rests each round), 6 → 15.
- **Order for one pitch:** a small backtracking search orders the matches so no team plays twice in a row where possible and rest is shared fairly. Example for 4 teams: `A–B, C–D, A–C, B–D, A–D, B–C`.
- Settings per tournament: match length, break, start time, number of pitches (1 or 2), single or double round robin. Times are calculated automatically.

### Standings & closing
- Win 3 / draw 1 / loss 0 (configurable).
- Tie-breakers: points → goal difference → goals scored → head-to-head.
- **If 1st or 2nd place is still tied (decided): an ADMIN decides and must write a note** (e.g. "won on penalties 3–2"). The app will not close the tournament until that decision and note are saved. The note is shown with the final table and kept in the audit log.
- When all results are entered, an ADMIN **closes** the tournament. This writes ledger rows: every player on the **winner team gets +2** and every player on the **runner-up team gets +1**. Reopening reverses those rows.
- **3 teams or fewer (decided): only the winner team gets points, +1 each**; the runner-up gets nothing. On the leaderboard such a tournament still counts as a win (wins/runner-up places are counted by the ledger row's reason, not by its points).
- Registered guests (non-members) can play but get no points.

### Built in M6
- **Schedule:** created when the teams are published (and rebuilt when they are republished). Circle method, then a branch-and-bound search puts the matches into time slots (one match per pitch): back-to-back matches cost 100, waiting costs rest², so rest is short and even. No back-to-back for 5 and 6 teams on one pitch; with 4 teams 2 are unavoidable. A double round robin orders the second leg after the first. Settings on the admin results page (only before the first result): minutes per match (empty = fit between start and end time), break (default 2), 1 or 2 pitches, single/double. The page warns when the schedule runs past the end time.
- **Status:** the first result moves PUBLISHED → LIVE; teams can no longer be changed. Clearing all results moves it back. Closing → CLOSED; reopening → LIVE.
- **Results:** admins only, on /admin/results. Members see fixtures, results and the live table on the weekly page (their team's matches highlighted), and closed tournaments on /tournaments/[id].
- **Ties for 1st/2nd:** "1=" means the rules cannot separate the teams. The admin picks 1st and 2nd only among the teams allowed by the table and must write a note (3–300 characters); it is stored on the tournament, shown on the results page and written to the audit log. Other teams keep their table place, never better than 3rd.
- **Real players (decided):** once every match of a team has a result (status LIVE), the team's LEADs and admins confirm on the team page who really played: untick registered players who did not show up (`team_players.absent`) and add active members who played without being in the team (`team_extras`; not someone who really plays for another team of the tournament). Closing credits **only real players** (+2/+1), and the leaderboard's "played" counts them. A team nobody confirmed counts as its team list. The admin results page shows which teams are confirmed; to fix after closing, reopen. Team cards mark no-shows ("vắng") and added players ("ra sân thêm").
- **Points ledger** (`points_ledger`): append-only. Closing adds +2 / +1 per member (guests none); reopening adds REVERSAL rows. Only the most recently closed tournament of the active season can be reopened, and only when no other tournament is running.
- **Leaderboard** (/leaderboard): public, no login. Lists every member who played a closed tournament of the season; medals for the top 3 places. Past seasons via the season tabs. The home page shows your season points and place.

### Weekly sign-up (built in M4)
- Only one tournament that is not CLOSED exists at a time. It belongs to the active season.
- Members sign up or withdraw themselves while the status is OPEN and the deadline has not passed. A profile with a position is required.
- Up to the player limit (default 48) a sign-up is IN; after that it goes on the WAITLIST. When a place frees up (withdrawal, removal, higher limit), the earliest waitlisted entry moves up automatically. Withdrawing and signing up again puts you at the end of the queue.
- Any member can bring a guest (name, position, estimated level 1–10 for balancing) while registration is open, and remove their own guest. Guests use the same queue.
- After the deadline only admins change the list (add a member, add a guest, remove, move a waitlisted player in even above the limit), until teams are generated.
- **An admin who removes someone else (member or guest) must give a reason (3–200 characters).** The reason, the admin's name and the time are shown to every member in a "Removed by admin" section of the weekly page, and the removed member sees it in their own status. Removing yourself or your own guest needs no reason. Signing up again clears the reason.
- An admin cannot end a season while its tournament is not closed; an OPEN tournament can be deleted.
- A tournament has a start and an end time on the same day (end after start). Times are entered and shown in the group's time zone (`APP_TIMEZONE`, default Europe/Berlin).

### Season leaderboard (public)
`points = Σ ledger rows in the season`. Tie-breakers: more wins (+2 entries) → more runner-up finishes → more tournaments played. The top 3 are highlighted. Only one season can be active at a time. ADMIN starts and ends seasons; past seasons stay viewable.

---

## 6. Player cards

### Full card (eFootball style, 5:7 ratio)
- **Top left:** large total score and position badges (primary large, secondary small, each with its own score).
- **Centre:** avatar photo with the background removed, placed over a **jersey drawn in SVG** in the colors and pattern of the chosen club, national team or idol (plain, stripes, hoops, halves, sash).
- **Bottom:** name, shirt number, and the name of the chosen club/team/idol.
- **Frame tier by score:** < 5 bronze · 5–6.9 silver · 7–8.4 gold · ≥ 8.5 "legend" (dark holographic).
- "Provisional" ribbon while the player has fewer than 3 peer ratings.

### Compact card (for the pitch)
Avatar, total score, name, number. About 64–80 px wide on phones.

### Avatar pipeline (built in M8)
Upload a photo or take one with the camera (front camera on phones, webcam on desktop; on plain http where the browser has no camera API, the phone's own camera through the file input) → crop in the browser (drag + zoom, oval face guide) → 1024 px JPEG → the server re-encodes it with sharp (drops EXIF incl. location) and stores it in `UPLOAD_DIR` (default `data/uploads`). Photos are served only to signed-in members (`/api/media/…`, random names). Members can delete their photo. Background removal was dropped: the AI portrait replaces it.

### "Who I love" → jersey (built in M8)
**The member's wish** for the AI card: free text, max 200 chars (clothing, background, pose, art style …; was "who I love" until Dec 2026). It goes word for word into the image prompt and wins over the defaults (jersey, dark background, photorealism), except that the face always stays the member's. The jersey is still read from it: first a **built-in list** (`src/domain/jersey.ts`: ~50 clubs/nations incl. V-League, ~35 footballers with their team and number; accents and short names like "Barca", "MU", "đội tuyển Việt Nam" work). If nothing matches and an AI text model is configured, the model maps the text to colors/pattern/number (checked before use). Nothing found or empty text → the member's **VFC kit**: white/black or red/black, picked at random once per member (no selector; migration 0014 rolled it for existing members without a loved team or AI card). Only names and colors, no crests or logos.

### AI portrait (built in M8, optional)
- Via **OpenRouter**, configured only by environment variables (`OPENROUTER_API_KEY`, `OPENROUTER_IMAGE_MODEL`, `OPENROUTER_TEXT_MODEL`, optional `OPENROUTER_BASE_URL`), per environment in `.env.development.local` / `.env.production.local` or the server environment. Every `.env*` file except `.env.example` is gitignored; the key is read only on the server.
- The image model gets the face photo (1024 px) as a **photo edit**: keep the face exactly (features, skin, hair, expression, head angle; no beautifying, no drawing style), change only clothes, framing and background. The jersey is named (**"the current home jersey of Argentina … number 10"**, with its crest, colors as a reference) so it is recognisable (decided after the first test: colors-only jerseys were not); sponsor names and manufacturer logos are left out. Default model `google/gemini-3-pro-image` (best at keeping faces). Cards with crests are only visible to signed-in members. Result: 1024 px JPEG on the card; score, positions and name are still drawn by the app, so they are always correct.
- **The photo goes to OpenRouter only when the member presses "Draw with AI"** (said next to the button). **At most 2 AI portraits per member per calendar week** (Monday–Sunday in the app time zone; decided). Only successful drawings count (stored in the audit log, so restarts don't reset it); failed attempts are capped at 6 per day. One at a time. The profile shows how many are left.
- A new photo removes the old portrait (it would show the wrong face). Changing the wish keeps it until the member draws again; "Draw" saves an unsaved wish first. Without AI or before drawing: the photo over the SVG jersey; without a photo: initials over the jersey.

### Sharing
- Public URL `/{locale}/p/{shortId}` shows the card, with an OG image so the link preview in chat apps is the card itself.
- A "Share" button uses the Web Share API on mobile; "Download PNG" uses html-to-image.

---

## 7. Formation

- 8v8 templates: **3-3-1, 3-2-2, 2-3-2, 3-1-2-1, 2-4-1, 4-2-1**, plus "custom". In 4-2-1 the outer defenders are full-backs (CB or a winger).
- **Auto-proposal:** choose the template that best fits the team's position groups, then place players in slots by best position match (a small Hungarian/greedy assignment). Extra players go on the **bench**.
- The pitch is drawn as SVG, with compact cards placed at **normalised coordinates (x, y in 0–1)**, so it looks the same on any screen.
- The **captain (LEAD) or ADMIN** drags and drops players (dnd-kit, touch supported), including swaps with the bench, then saves and shares.
- Everyone can see every team's formation and lineup. A share link and OG image work the same way as for cards.

### Built in M7
- `domain/formation.ts`: the 6 templates (GK + 7 slots each, normalised coordinates, own goal at the bottom) and "custom". Each slot lists the positions that fit it, best first. Fit score: assigned position in the slot 10 − rank, other own position 7 − rank, a neighbouring position 2, never a field player in goal or a pure keeper in the field (−20), + 0.05·score. **Auto-proposal:** exact assignment for each template (DP over filled slots), best template wins, empty slots cost 5, the rest go to the bench (strongest first).
- **Storage:** the lineup is JSON on the team (`teams.formation`: template, slot → player, free coordinates for custom, bench) instead of x/y columns on team_players; `formation_version` guards against two editors overwriting each other ("someone else just saved"). Nothing saved = the auto-proposal is shown. Players who join or leave the team after a save are reconciled (new ones go to the bench).
- **Editor** (`/teams/[id]`): the team's LEADs and admins, while the tournament is PUBLISHED or LIVE. Drag and drop (dnd-kit, mouse and touch) or tap a player and then the target: swap on the pitch, swap with the bench, move to an empty slot, to the bench, or (custom) anywhere on the pitch, at most 8 on the pitch. Changing the template keeps the players on the pitch. "Reset to proposal" deletes the saved lineup. A player outside their positions gets an amber "!".
- **Viewing:** every member sees every team's formation (links from the weekly page, home page and closed tournaments). Public share link `/f/{shareId}` without login (random id per team, Web Share API or copy). The OG image follows in M8 with the card images.

---

## 8. Data model (Drizzle / SQLite)

```
members            id, display_name, shirt_number, height_cm, weight_kg, avatar_url,
                   card_ref_type(CLUB|NATION|IDOL), card_ref_id, role(ADMIN|LEAD|STANDARD),
                   locale(vi|de), username, password_hash, status(INVITED|ACTIVE|INACTIVE),
                   position1, position2 (max 2 positions, stored on the member),
                   share_id, created_at
invite_codes       id, member_id, code_hash, created_by, expires_at, used_at
sessions           id, member_id, expires_at
skill_ratings      id, ratee_id, rater_key ('self' or HMAC), attr_set(FIELD|GK),
                   skill, speed, physical, stamina, def_aware, off_aware,
                   gk_skill?, foot_skill?, def_mgmt?, updated_at
                   UNIQUE(ratee_id, rater_key, attr_set)
social_ratings     ratee_id, rater_key, value(1-5), updated_at   UNIQUE(ratee_id, rater_key)
score_cache        member_id, position, total, n_peers, computed_at  (recomputed on rating change)
catalog_items      id, type(CLUB|NATION|IDOL), name, color1, color2, pattern, number?
seasons            id, name, start_date, end_date?, status(ACTIVE|CLOSED)
tournaments        id, season_id, date, reg_deadline, status(OPEN|DRAFT|PUBLISHED|LIVE|CLOSED),
                   num_teams, settings_json (match length, pitches, points rules…)
registrations      tournament_id, member_id|guest_name, status(IN|WAITLIST|OUT), created_at
teams              id, tournament_id, color, formation_template, formation_version,
                   power, avg_total, morale (snapshot), final_rank, rank_note?
team_players       team_id, member_id, assigned_position, score_snapshot,
                   x, y, is_bench
matches            id, tournament_id, round, order_no, pitch, start_time,
                   home_team_id, away_team_id, home_goals?, away_goals?, entered_by
points_ledger      id, season_id, tournament_id, member_id, points(+2|+1|reversal), reason
settings           key, value_json   (weights, W_self, balancer α β γ δ…)
audit_log          id, actor_id, action, payload_json, at
```

---

## 9. Screens (mobile-first; bottom navigation on phones, sidebar on desktop)

| Area | Screens |
|---|---|
| Public | Season leaderboard · weekly page · players (no height/weight/photo) · team formations · closed tournaments · shared card · shared formation · login · redeem invite code |
| Me | My card · edit profile (positions, number, height, weight) · self-evaluation (one tab per attribute set) · avatar & card style · language |
| Players | Player list (search and filter by position) · player detail → "Rate skills", "Rate social" |
| This week | Register / withdraw · participant list · teams & colors · formations · fixtures with times · live standings |
| Admin | Members & roles · invite codes · seasons · create tournament · team generator (3 proposals, manual swaps, publish) · result entry · close or reopen · settings (weights) |

---

## 10. Project structure

```
vfc-manager/
  src/
    app/[locale]/(public)/leaderboard, p/[shareId], f/[teamId], login, join
    app/[locale]/(app)/me, players, week, admin/...
    app/api/og/card/[shareId]/route.tsx      // PNG share images
    app/api/og/formation/[teamId]/route.tsx
    domain/        scoring.ts  morale.ts  balancer.ts  schedule.ts
                   standings.ts  formation.ts  ledger.ts     (+ *.test.ts)
    db/            schema.ts  client.ts  seed/ (catalog.json, demo data)
    server/        auth.ts  permissions.ts  actions/*.ts
    components/    PlayerCard  CompactCard  Pitch  RatingSliders  TeamPanel ...
    i18n/          messages/vi.json  messages/de.json  request.ts
  drizzle/         migrations
  e2e/             playwright specs
```

---

## 11. Milestones

| # | Scope | Result |
|---|---|---|
| **M0** | Repo, Next.js, Tailwind/shadcn, Drizzle + SQLite, next-intl (vi/de), lint/test/CI | Empty app in both languages |
| **M1** | Auth, invite codes, members, roles, admin member management | Members can log in |
| **M2** | Profile, positions (max 2), self-evaluation for FIELD/GK sets, `domain/scoring`, basic CSS card | Each member has a card with a total score |
| **M3** | Anonymous peer skill ratings, social ratings, score cache, provisional badge | Scores reflect the group's opinion |
| **M4** | Seasons, weekly tournament, registration with deadline, guests, waitlist | Weekly sign-up runs in the app |
| **M5** | `domain/balancer` and `morale`, admin generator UI (3 proposals, swaps, colors, publish) | Balanced teams |
| **M6** | `domain/schedule` and `standings`, result entry, close/reopen, points ledger, public leaderboard | **MVP: a full weekly cycle** |
| **M7** | Formation auto-proposal, drag-and-drop editor, save, share | Lineups on the pitch |
| **M8** | Card polish: avatar crop and background removal, catalog with SVG jerseys, tiers, OG images, share/download; optional AI portraits | eFootball-style cards |
| **M9** | Responsive QA on phones, PWA manifest (install to home screen), GDPR basics (consent, delete/export my data), backups, deploy | Production |

M0–M6 is the core and lets the group run a real week. M7–M9 make it look good and make it easy to share.

**Testing focus:** unit tests for every function in `domain/` (score ranges, morale with missing ratings, balancer on fixed seeds with 30/40/48 players and few GKs, schedules for 4/5/6 teams with no back-to-back matches, tie-breakers, ledger reversal). Playwright covers: invite → profile → rating → registration → teams → results → close → leaderboard.

---

## 12. Privacy (members live in Germany → GDPR)
Face photos, height and weight are personal data. Each member gives consent at sign-up, and can delete their own avatar and profile and export their data. A face photo is sent to the AI service (OpenRouter → the model's provider) only when the member asks for an AI portrait. Shared card links can be turned off in the profile. Ratings are stored only in HMAC-keyed form (Section 3.6).

---

## 13. Decisions

| # | Topic | Decision |
|---|---|---|
| 1 | LEAD role | Permanent role. A team can have several LEADs; every LEAD on the team can edit its formation. |
| 2 | Self vs peer weight | Self-evaluation counts ×2. ADMIN ratings are normal peer ratings. |
| 3 | Old jury scores | Not imported. Everyone starts from their self-evaluation. |
| 4 | Ties for 1st/2nd | Admin decides and must add a note. |
| 5 | Social score | Hidden from everyone; used only for team morale. Team morale (rounded, teams of 4+) is visible to all members. |
| 6 | Hosting | Own server (Docker Compose + Caddy + SQLite + Litestream). |

### Still open (defaults in brackets)
- **Login:** username + password after redeeming an invite code? *(yes)*
- **Card artwork:** generic colors/patterns only, or the optional AI portraits (needs an OpenAI/Google image API key, not a Claude key)? *(generic first)*
- **Match points:** win 3 / draw 1 / loss 0? *(yes)*
