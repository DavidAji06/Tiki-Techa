# Tiki-Techa

A full-stack fantasy football + tactical simulation platform. Blends classic Fantasy Premier League-style squad building with manager-style gameplay — transfers, budgets, simulated matches, a heuristic AI manager, and a live ML-driven valuation model.

Built as a portfolio project and fun game

## Tech Stack

- **Backend:** Java 21, Spring Boot (Spring Web, Spring Data JPA, Spring Security)
- **Database:** PostgreSQL 15
- **Data Pipeline:** Python (psycopg2, requests) — ingests real Premier League data from the official Fantasy Premier League API
- **ML Service:** Python (scikit-learn, pandas, FastAPI) — trains and serves a player-form regression model
- **Frontend:** Next.js (App Router), TypeScript, React
- **Auth:** JWT (stateless, via Spring Security)
- **Containerization:** Docker Compose (PostgreSQL)

## Architecture

```
┌─────────────┐        ┌──────────────────┐        ┌─────────────┐
│   Next.js   │ <────> │   Spring Boot     │ <────> │ PostgreSQL  │
│  (frontend) │  REST  │    (backend)      │  JPA   │             │
└─────────────┘        └────────┬─────────┘        └─────────────┘
                                 │  ^
                          REST   │  │ UPSERT
                                 v  │
                        ┌──────────────────┐      ┌──────────────────┐
                        │  Valuation service│      │  Python ingestion │
                        │  (FastAPI + ML)   │      │  (data-pipeline)  │
                        └──────────────────┘      └──────────────────┘
                                                             │
                                                             v
                                                   Fantasy Premier League API
```

The backend is the single source of truth and API gateway. The Python ingestion pipeline runs independently to seed/refresh player, team, and fixture data directly into PostgreSQL. The Python valuation service is a separate, always-on microservice: the backend calls it live, over HTTP, every time a match is simulated, to get a form prediction for each starting player and update their market price accordingly.

Within the backend, business logic follows a **Controller → Service → Repository** layering: controllers handle HTTP concerns only, services own validation and business rules (the transfer ledger, match simulation), and repositories handle persistence. Outbound calls to the valuation service go through a dedicated `ValuationClient`, keeping the HTTP-client concern isolated from the simulation logic that uses it.

On the frontend, a shared `AuthContext` (React Context) holds the JWT and exposes `login`/`logout` to every page; a `NavBar` component ties all routes together.

## Features Implemented So Far

**Auth & Users**
- User registration and login with BCrypt password hashing
- Stateless JWT-based authentication, validated on every request via a custom Spring Security filter
- Global CORS + security configuration protecting every endpoint except auth, health and the read-only player market (public so visitors can browse before registering). Match timelines are visible only to the two squads that played (anyone else gets a 404, so match IDs can't be probed)
- Sensitive fields (password hashes) excluded from all API responses via `@JsonIgnore`
- Registration input validated (username 3–30 of letters, digits, `_ . -`; password 8 characters to BCrypt's 72-byte limit); duplicate usernames, and duplicate squads for one user, are rejected by database unique constraints, so even simultaneous requests get a clean 409
- Missing, invalid or expired tokens get a 401; the frontend then logs the user out and returns them to the login page with a "session expired" message
- **Colours**: every manager belongs to Tempo, Riot or Bastion, picked when registering (older accounts pick at their next login). They decide the accent colour, the crest edge and which league you play in, but never how strong a squad is. Switching sides is only possible between seasons
- Frontend: `/register` and `/login` pages, JWT stored client-side and attached automatically to authenticated requests

**Data Pipeline**
- Python script ingesting real Premier League team, player, and fixture data from the official FPL API
- UPSERT semantics (safe to re-run for weekly data refreshes) with transactional rollback on failure
- Refreshes never erase the in-game market: FPL's real price is stored separately (`fpl_cost`), and a refresh moves each in-game price only by how much the real price changed since the last refresh. These real-world changes are written to the same `price_changes` log as match-driven ones, so every price can be traced back through the log
- Each refresh also saves every player's last five real gameweeks (`player_gameweeks`), which drive the form chart, the in-form marker and Gameweek Matches, plus any older one a league match is still waiting for
- Correct currency handling: prices stored as `BigDecimal`/`Decimal` throughout, never floating point

**Player Data API**
- `GET /api/players` with combinable, optional filtering (position, team, max cost) via JPA Specifications
- Relational data model (`Team` ← `Player`, `Team` ← `Fixture`) with proper foreign key constraints
- Frontend: `/players` — the transfer window. Your 15 squad places sit at the top with each player's profit or loss and a Sell button, and an empty place shows who you can afford for it. Below are the carousel and a wall of player cards, with quick filters (in form, bargains, price rising) and a side panel to sign or sell from

**Squad Builder & Financial Ledger**
- Full FPL-style 15-player squads (11 starters + 4 bench), backed by a dedicated `SquadPlayer` join entity carrying purchase price and starting status
- Buy/sell transfer endpoints with strict `BigDecimal` precision — no floating-point rounding errors in the budget
- **Concurrency-safe transactions**: pessimistic row-locking (`SELECT ... FOR UPDATE`) on a squad's budget, preventing race conditions from simultaneous transfers
- Full validation chain on every purchase: duplicate squad/player checks, budget sufficiency, positional squad limits (max 2 GK / 5 DEF / 5 MID / 3 FWD), and a max-3-players-per-real-world-team rule
- Selling refunds at **current market price** rather than original purchase price — a deliberate design choice letting users make real trading decisions, distinct from real FPL's rules
- Full transaction audit log (`GET /api/transfers`, filterable by type/price range); each user only ever sees their own transfers
- Lineup management: submit a full starting XI in one request, validated as a whole (exact position-count bounds, all players confirmed to belong to the squad) before being applied atomically. Purchases always join the bench, and both squads' XIs are re-validated before every match, so buying or selling can never sneak an illegal lineup onto the pitch
- Frontend: `/squad` — view budget and roster, sell players, and set the starting XI via checkboxes with a live selection counter (client-side count check plus full backend validation)

**Match Simulation Engine**
- Head-to-head match simulation between two real squads, using only each squad's **starting XI**
- Attack/defense ratings derived from real ingested player statistics (goals, assists, clean sheets, goals conceded), split by position group
- Expected goals modeled as a genuine **Poisson process** (goals sampled via Knuth's algorithm) rather than arbitrary randomness — the same statistical approach used in real football analytics models
- Full match event timeline: goals placed at realistic minutes and attributed to real attacking players; independent per-player card probability (yellow/red)
- Playing a match requires login: one side is always your own squad, so nobody can trigger matches (and the price movements they cause) for squads they don't own
- **Captain**: one starter whose goals and assists (or clean sheets) count 25% more towards the squad's rating, and who is likelier to be the scorer if he's an attacker. AI managers pick one too
- **Player ratings**: every goal can have an assist, and every starter gets a rating out of 10 from his goals, assists, cards, clean sheet and the result. They are saved with the match (`match_performances`), so replays always agree; matches from before this show goals and cards only
- Frontend: `/matches` — pick an opponent from the list of squads (`GET /api/squads`, which shows which are ready to play), simulate, and view the resulting scoreline and full event timeline sorted by minute

**AI Managers**
- Four AI managers to choose from (Easy, Medium, Hard, Expert), each with a real 15-player squad under the same rules as users: £100m, position limits and at most 3 players per club
- `AiSquadBuilder` picks the squads from current player stats. Expert is the strongest squad it can find for the budget; the other levels aim for 88%, 70% and 45% of its ratings. They are created on first use and rebuilt once a day, so they can't go stale as real form changes
- The AI accounts can't be logged in to, and usernames starting `ai_` are reserved. The original `ai_manager` account becomes the medium level, keeping its match history
- Deterministic weakness-scouting: before kickoff the AI compares the user's attack and defense ratings, then presses forward against a weak defense or sits back against a weak attack. The boost grows with the level, and Easy doesn't adapt at all
- Friendlies against them are practice: they never earn league points or move prices
- `GET /api/matches/vs-ai/benchmark` runs N simulations against a chosen AI and returns a win/draw/loss tally

**Colour leagues**
- Tempo, Riot and Bastion each have a league of 20. Everyone plays everyone home and away: 38 matches, two per real gameweek, so a season covers gameweeks 1-19 or 20-38. A season opened late is shorter
- **Two kinds of match every gameweek**, sharing one deadline (the gameweek's first real kick-off), when every XI, captain and game plan is locked:
  - **Season Match**, judged on the whole season: played at the deadline from season totals and *club form* (a player's ratings in your last four league matches, worth up to 10% either way), with some luck
  - **Gameweek Match**, judged on that gameweek only: played once the gameweek's last real match is final, from the real points the locked XI scored. No luck: the same points always give the same score
- **Game plans**: Attack, Balanced or Defend trade 20% of one end for the other, hidden until the match has been played
- Matches play themselves. A lineup left incomplete at the deadline is completed by the game from the squad
- Named AI managers of mixed strength hold every place no real manager has taken. A manager with a full XI takes over from a mid-table AI manager, with their points and remaining fixtures; when a division has no AI managers left, another opens
- `SeasonService` runs all of this every 30 seconds from what is stored, so after any downtime it simply catches up. It assumes a single backend (`LEAGUE_SCHEDULER_ENABLED=false` turns it off)
- Standings are worked out from the results (`LeagueTable`), so there is no stored total that could drift
- Only league matches with a real manager in them move prices

**End of season**
- Each side's champion is the best-placed **real** manager in its first division, even if an AI manager finishes above them. An AI manager is only champion of a side with no real managers
- The three champions meet in a **play-off**: each plays the other two, one Season Match an evening at 8pm UK time, starting the evening after the season ends. Most points wins, then goal difference, goals scored and the better league record. Anyone can watch these matches; they don't move prices or count towards club form
- **Promotion and relegation** (`Promotion`): each side's real managers are put in one order and cut into divisions of 20, with the best three of a division ahead of the worst three of the one above. AI managers give up their places first, so fewer real managers go down when the division above has some, and newcomers start at the bottom. The league table marks who would go up and down if the season ended now
- The next season waits for the final tables, unless they are still incomplete a day before its first deadline. Managers can change sides between the two
- **Rivalry**: the sides are ranked on the real points their managers' XIs score each gameweek, averaged per manager (`RivalryService`). League points can't compare them: every colour league match is between two managers of the same side. Only real managers count, unless a side has none yet. The points are kept on each Gameweek Match, so old seasons don't change when the real data moves on
- Titles go on the roll of honour, as a star on the winner's crest (up to three) and on their manager page

**Private leagues**
- Anyone with a full XI can create one and share its six-character code or an invite link (`/join/CODE`), which is remembered while a new manager signs up and picks a squad. A manager can be in five at once, always with the same squad
- Whoever creates it picks the size (up to 20), whether AI managers fill empty places, how many times everyone plays everyone, and the pace: **two matches a gameweek**, like the colour leagues, or **one Season Match every evening** at 8pm UK time
- It waits in a lobby until the creator starts a season. Joining later takes over an AI manager's place if there is one, otherwise it means waiting for the next season. At the end the champion goes on the roll of honour and the league returns to its lobby
- Someone who leaves mid-season, or is removed, is replaced by an AI manager. Removing someone also changes the code
- Lineups lock and matches are played by the same code as in the colour leagues. Private matches never move prices, and club form is kept separately for each league
- `backend/src/main/resources/schema.sql` runs on every start and loosens two rules on the older `leagues` table, which Hibernate can't do by itself

**Valuation Model**
- A Linear Regression model trained on real per-gameweek player histories pulled from FPL's own historical API (`element-summary/{id}/`), predicting a player's **next-gameweek points** from their season-to-date form: per-gameweek averages of minutes, points, goals, assists and clean sheets
- **Training and serving share one feature module** (`data-pipeline/features.py`). In training, features come from cumulative sums over each player's gameweek history; when serving, the backend sends the season totals from the database plus the number of gameweeks they cover (saved by `ingest.py` together with the totals, so old data never drags predictions down), and the service builds the identical per-gameweek averages. This rules out train/serve skew (an earlier version trained on single-gameweek stats but was served season totals, so predictions were far out of range)
- Honestly evaluated against a baseline (always predicting the training mean) on a **time-based split** — trained on earlier gameweeks, tested on later ones, so no future data leaks into training: model MAE 1.24 vs. baseline 1.79 points (~31% better)
- Served live from a separate FastAPI microservice (`data-pipeline/valuation_service.py`), called by the Spring Boot backend once per simulated match with a single batched request for every starter. The call is made before the match's database transaction opens, so a slow or unavailable service never holds a connection or row locks; if it is down the match is still played, just without price changes
- Drives an in-game price mechanic: a starter's price rises 0.1 when predicted to score ≥ 4.0 points, falls 0.1 below 3.0, and holds in between, plus a 0.1 bump for actually scoring in that match — a deliberately more dynamic, more frequent pricing model than real FPL's
- **Abuse-resistant market**: only league matches with a real manager in them move prices, and nobody can start one, so prices can't be farmed by replaying matches. Each player's net movement is also capped at ±0.3 per day and prices never fall below 3.5. Every movement is recorded in a `price_changes` table that serves as both the audit log and the source for the daily cap, and the player rows are locked during the update so concurrent matches can't both overshoot the cap

**Frontend**
- Functional coverage of every backend feature through Phase 5 (auth, player browsing/buying, squad management, lineup editing, match simulation)
- One visual system across every page: forest green surfaces, a turf green accent, and Sofia Sans with its extra condensed cut for headings and scores
- Dark and light themes, a fixed sidebar on desktop and a bottom bar on phones
- Drag-and-drop pitch for picking the XI, a 3D player carousel on the market, and a match centre that plays each result out minute by minute. The effects (`components/fx`) are hand-written, with no animation library, and respect the reduced motion setting
- **Versus screen** before a friendly, and a **match-up page** for every league fixture: both XIs facing each other with the number that counts on each shirt, what decides this kind of match, your game plan and what each result would do to your league place. After a league match, "Why you won" shows where the score came from
- **After the match**: the winner's colours take over the scoreboard, with goalscorers, player of the match, top ratings and price changes
- **Movement with a meaning**: league rows, form and prices animate from what you last saw to what is true now (`lib/seen.ts`), and open pages refresh every minute so other managers' results show up by themselves. The date of the next real gameweek is shown on the Club and Fixtures pages
- **Squad cards**: borders by position (colours checked for colour-blind readers and always labelled), markers for the captain and in-form players (five or more points a week over the last five), and a side panel with stats, price and recent points
- **Demo club**: "Try the demo club" on the front page runs the whole interface in the browser with invented players (`lib/demo.ts`), with no backend needed
- Guided home page (step-by-step progress from creating a squad to playing), player search/filter/sort with in-squad and affordability markers, squad page with live formation checks and price changes since purchase, opponent picker and AI match/benchmark on the matches page, match history, and a transfer history page
- Backend URL configurable through `NEXT_PUBLIC_API_URL` (defaults to `http://localhost:8080`)

## Getting Started

This project now runs **three** backend-adjacent processes alongside the frontend: PostgreSQL, the Spring Boot API, and the Python valuation service. Start them in this order.

**0. Configure secrets**
```bash
cp .env.example .env   # then set POSTGRES_PASSWORD and JWT_SECRET (e.g. `openssl rand -hex 32`)
```
The repo-root `.env` is git-ignored and read by docker compose, the backend and the data pipeline. Real environment variables take precedence.

**1. Start PostgreSQL**
```bash
docker compose up -d
```

**2. Start the valuation service**
```bash
cd data-pipeline
python -m venv venv
source venv/Scripts/activate   # git bash on Windows
pip install -r requirements.txt
python train_valuation_model.py   # trains and saves valuation_model.joblib (run once, or after refreshing player_gameweek_history.csv)
uvicorn valuation_service:app --port 8000
```
Leave this running. The Spring Boot backend calls it on every match simulation (at `http://localhost:8000` by default; override with the `VALUATION_SERVICE_URL` environment variable).

**3. Start the backend**
```bash
cd backend
./gradlew bootRun
```
Confirm it's running: `curl http://localhost:8080/api/health`

**4. Seed the database** (in a separate terminal, same venv)
```bash
cd data-pipeline
source venv/Scripts/activate
python ingest.py
```
Locally nothing refreshes the data for you: run this again after each gameweek.

**5. Start the frontend**
```bash
cd frontend
npm install
npm run dev
```
Visit `http://localhost:3000/players`.

## Hosting

`docker-compose.prod.yml` runs the frontend, the backend, the valuation service, `ingest` and PostgreSQL on one server (built for ARM or x86). The server is shared with other projects, so HTTPS and the site's address are handled by a shared Caddy that lives in its own repo. It reaches this app over the shared `web` Docker network as `tiki-techa-frontend` and `tiki-techa-backend`; nothing here publishes a port.

```bash
docker network create web   # once per server, if the shared Caddy hasn't already
cp .env.example .env        # set POSTGRES_PASSWORD, JWT_SECRET and DOMAIN
docker compose -f docker-compose.prod.yml up -d --build
```
The site and API share one address, so `NEXT_PUBLIC_API_URL` is built empty and the browser calls `/api` directly. The shared Caddy sends `/api/*` to the backend and everything else to the frontend.

The `ingest` service loads the players a few minutes after the first start and refreshes them every day. To refresh by hand: `docker compose -f docker-compose.prod.yml run --rm ingest python ingest.py`.

## API Overview

| Method | Endpoint                     | Auth required | Description                                   |
|--------|-------------------------------|:--------------:|------------------------------------------------|
| POST   | `/api/auth/register`          | No             | Create a new user account: `username`, `password` and `colours` (`TEMPO`, `RIOT` or `BASTION`) |
| POST   | `/api/auth/login`             | No             | Authenticate and receive a JWT                  |
| GET    | `/api/players`                | No             | List players, optionally filtered by `positionId`, `teamId`, `maxCost` |
| GET    | `/api/players/price-movements`| No             | Net price change per player over the last `days` (default 7) |
| GET    | `/api/players/form`           | No             | Every player's recent gameweeks added up: points, appearances, gameweeks |
| GET    | `/api/players/gameweeks`      | No             | The last five real gameweeks of the players in `ids` (comma-separated), oldest first |
| GET    | `/api/health`                 | No             | Backend + database connectivity check           |
| GET    | `/api/account`                | Yes            | The authenticated user's username and colours (null until picked) |
| PUT    | `/api/account/colours`        | Yes            | Pick or change `colours` |
| POST   | `/api/squads`                 | Yes            | Create a squad for the authenticated user       |
| GET    | `/api/squads`                 | Yes            | List every squad (manager, AI level, player count, ratings, whether it has a valid XI) for choosing an opponent |
| GET    | `/api/squads/{id}`            | Yes            | View any manager's squad (players and starting XI) |
| GET    | `/api/squads/me`              | Yes            | Get the authenticated user's squad and players  |
| PATCH  | `/api/squads/lineup`          | Yes            | Set the starting XI (validated as a whole) and, optionally, `captainId` (must be a starter; left out, the current captain stays if he still starts) |
| POST   | `/api/transfers/buy`          | Yes            | Buy a player into the authenticated user's squad|
| POST   | `/api/transfers/sell`         | Yes            | Sell a player from the authenticated user's squad, refunded at current market price |
| GET    | `/api/transfers`              | Yes            | List the authenticated user's own transactions, optionally filtered by `type`, `minAmount`, `maxAmount` |
| POST   | `/api/matches`                | Yes            | Play a friendly against `opponentSquadId`. Optional: `home` (default true) |
| GET    | `/api/matches/me`             | Yes            | The authenticated user's 20 most recent matches, newest first |
| GET    | `/api/matches/{id}/events`    | Yes            | Get the event timeline for a match your squad played, or any play-off match, ordered by minute |
| GET    | `/api/matches/{id}/performances` | Yes         | Every starter's rating, goals, assists and price change in a match your squad played, best first |
| GET    | `/api/matches/head-to-head/{squadId}` | Yes    | The authenticated user's record against one squad |
| GET    | `/api/fixtures/next-gameweek` | Yes            | The next real gameweek and its first kick-off |
| GET    | `/api/matches/vs-ai/benchmark`| Yes            | Run `runs` (default 50, max 500) simulations against the AI squad `aiSquadId` and return a win/draw/loss tally (nothing recorded, no price changes) |
| GET    | `/api/league`                 | Yes            | The authenticated user's league: season, standings, their fixtures with deadlines, game plans and results, club form, who would go up and down, and where they finished last season. Between seasons, the one just finished |
| GET    | `/api/league/fixtures/{id}`   | Yes            | Both sides of one of the user's fixtures, with the number that counts for each starter |
| PUT    | `/api/league/fixtures/{id}/plan` | Yes         | Choose `plan` (`ATTACK`, `BALANCED` or `DEFEND`) before the deadline |
| GET    | `/api/private-leagues`        | Yes            | The user's private leagues: settings, code, members, the current or last season, and past champions |
| POST   | `/api/private-leagues`        | Yes            | Create one: `name`, `size`, `fillWithAi`, `pace` (`GAMEWEEK` or `EVENING`), `meetings` (1-4) |
| POST   | `/api/private-leagues/join`   | Yes            | Join with a `code` |
| PUT    | `/api/private-leagues/{id}`   | Yes            | Change the settings between seasons (creator only) |
| POST   | `/api/private-leagues/{id}/start` | Yes        | Start the next season (creator only) |
| DELETE | `/api/private-leagues/{id}/members/{squadId}` | Yes | Leave, or remove a member (creator only) |
| GET    | `/api/seasons`                | Yes            | The latest two seasons of the colour leagues: the sides' averages, the champions (or leaders) and the play-off, plus every title ever won |

## Roadmap

- [x] **Phase 1** — Infrastructure & pipe check (Docker, Spring Boot, Next.js talking to each other)
- [x] **Phase 2** — Auth & user persistence (JWT, BCrypt, Spring Security)
- [x] **Phase 3** — Core data ingestion & read-only player view
- [x] **Phase 4** — Squad builder & financial ledger (BigDecimal precision, transactional locking, positional validation)
- [x] **Phase 5** — Match simulation engine v1 (Poisson-based scoring, event timeline)
- [x] **Frontend for Phases 1–5** — functional coverage of auth, players, squad, and matches
- [x] **Phase 6** — AI valuation model (trained, evaluated, served live) & heuristic AI manager (scouting, tactics, benchmarked win rate)
- [ ] **Phase 7** — Further web usability polish

## Future Improvements

- **Refresh-token auth**: short-lived in-memory access token + long-lived httpOnly-cookie refresh token, rather than the current single long-lived JWT — considered and consciously deferred in favor of shipping features first.
- **Match opponents**: opponents are currently picked from a list of every squad; planned options are challenging a friend directly or being matched against a randomly generated opponent squad.
- **Single-player lineup toggle**: new signings always join the bench and the XI can only be changed through the full lineup PATCH; a dedicated single-player swap would be a smaller, more ergonomic addition.

## Notes

- Money is always handled as `BigDecimal` (Java) / `Decimal` (Python) — never floating point — to avoid rounding errors in the transfer market and ledger.
- Transfer market concurrency (e.g. two users buying the last available player simultaneously) is handled via transactional locking at the database level — see Phase 4.
- Service methods that require the pessimistic lock or perform multiple related writes are annotated `@Transactional` at the service layer; controllers stay free of transaction management to avoid nested-transaction pitfalls (e.g. `UnexpectedRollbackException` when an inner exception marks a shared transaction rollback-only).
- The valuation model's target (next-gameweek points, not raw price change) was a deliberate choice: real FPL price changes are rare and mostly zero, so a model predicting them directly matched a do-nothing baseline almost exactly. Predicting points instead gave a target with genuine week-to-week variance, and a model that measurably outperforms a baseline.