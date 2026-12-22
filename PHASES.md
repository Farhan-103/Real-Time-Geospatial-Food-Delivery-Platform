# Phases

Work **one phase at a time**, in order. After each phase: run lint and the full test suite, then write the report required by `AGENTS.md`, then **stop**. Each phase lists its goal, tasks, and acceptance criteria. "Tests" means automated tests you must write in that phase. No git operations, no deployment files, ever.

---

## Phase 0 — Plan only (no code)
**Goal:** prove you understood the spec before writing code.
**Tasks:** read all docs; write `docs/IMPLEMENTATION_PLAN.md` with: the full file tree you will create; dependency list with versions; how you will run MongoDB-dependent tests; a risk list; every ambiguity or conflict you found with your proposed resolution (also copy these into `docs/ASSUMPTIONS.md`); and the Node/npm versions detected on this machine.
**Acceptance:** plan covers all phases; no code written; conflicts listed.

## Phase 1 — Server foundation, auth, roles, sockets skeleton
**Tasks**
- Create `server/` with the layout from the spec; `package.json` scripts; ESLint, Prettier; `.gitignore` (ignores `.env`, `node_modules`, `.seed-credentials.txt`, logs); `.env.example` from spec section 10.
- `config/env.js`: load and validate env, fail fast with a clear list; JWT secret auto-generation (spec 8.1) and `scripts/genSecret.js`.
- `config/db.js` (Mongoose connect using `MONGO_URI` + `MONGO_DB_NAME`; index sync helper script).
- Models: all models from spec section 6 (schemas and indexes), including `Counter` and `GeoCache`.
- `app.js` with helmet, cors, JSON limit, sanitizer, morgan (path only, no query string), rate limiters, routers, `notFound`, central `errorHandler` (error format from the contract), `asyncHandler`, `httpError`.
- Auth: register, login, me, change-password; `auth` middleware (loads user every request), `requireRole`, `mustChangePasswordGate`, `requireOwnership` helper.
- `server.js`: HTTP server + Socket.io with JWT handshake, automatic rooms (`user:<id>`, `delivery`, `admin`, `restaurant:<id>` when an owner exists), `map:join/leave`, `order:track/untrack` with the permission rules, and `sockets/realtime.js` emit helpers (`emitToRoom`, safe no-op when the socket server is not initialized).
- `scripts/seed.js`: admin + shared delivery account with random passwords printed once and written to `.seed-credentials.txt`.
**Acceptance:** `npm test` green; server starts against an in-memory or real Mongo; login works for the seeded accounts; wrong role gets 403; forced password gate works; invalid JWT socket connection is rejected; a user cannot join another user's order room.
**Tests:** env validation; register/login/me/change-password; token expiry/invalid; inactive user; RBAC and gate; rate limit on login; error format; socket auth and room rules; seed idempotency.

## Phase 2 — Geo utilities, address, place search
**Tasks:** `utils/geo.js` (all helpers from spec 7.1) with the required tests; `nominatimService` (queue with min interval, cache in `GeoCache`, timeouts, fallback text); `PUT/GET/DELETE /me/address`; `POST /geo/search` (rate-limited, no autocomplete use).
**Acceptance:** helpers pass accuracy tests at lat 0 and 60; address saved as latest-only; Nominatim failure never breaks saving; second identical reverse lookup is served from cache; queue never fires two requests closer than the configured interval.
**Tests:** geo helpers; address endpoints incl. invalid lat/lng and |lat| > 85; Nominatim service with mocked HTTP (cache hit, failure fallback, queue spacing with fake timers); rate limit.

## Phase 3 — Automatic discovery, claims, owner onboarding
**Tasks:** `overpassClient`; `importService` (customer discovery from saved address, deduplication and temporary cache), public claim list and claim submit; admin claims list, approve (creates owner with temp password, `mustChangePassword`), reject; `claim:new` socket event.
**Acceptance:** importing the fixture creates `UNCLAIMED` restaurants; running it twice creates no duplicates and changes nothing; unnamed or outside-bbox entries are skipped; claim → approve creates a working owner login that is forced to change its password; reject returns the restaurant to `UNCLAIMED`; two claims on one restaurant: second gets `409`.
**Tests:** parser against `fixtures/overpass-sample.json`; import idempotency; in-flight discovery sharing; Overpass failure → `502`; claim happy path, duplicate email, not-claimable, rate limit; approve rollback when the restaurant update fails; temp password never appears in logs.

## Phase 4 — Owner features
**Tasks:** owner profile (`GET/PATCH`), open toggle, **Go Live** with `PROFILE_INCOMPLETE` details, menu CRUD, sample-menu templates (`data/menuTemplates.js`), admin suspend/unsuspend, public restaurant detail and menu endpoints, `restaurant:live/hidden` events (rooms `map`, `admin`).
**Acceptance:** owner can only touch their own restaurant; Go Live fails with a precise checklist when something is missing; suspended restaurants disappear from user-facing endpoints; unsuspend restores correctly.
**Tests:** ownership (owner A vs owner B), Go Live rules, menu validation, template creation, suspend/unsuspend transitions, event emission.

## Phase 5 — Search and recommendation
**Tasks:** `searchService` and `recommendationService` exactly as spec 8.3 (`$geoNear` first stage, square filter, regex name search, `$facet` pagination); `GET /restaurants` and `/restaurants/recommended`; ensure indexes are created; `scripts/explain.js`; a test data factory that creates many restaurants around a point.
**Acceptance:** filters combine correctly; results carry `distanceMeters`; nothing outside the square is returned; unrated restaurants rank at the global average in recommendations; explain output shows index use (no `COLLSCAN`) on 1,000+ seeded restaurants.
**Tests:** each filter alone and combined; sort modes; pagination totals; `LOCATION_REQUIRED`; square-corner exclusion; recommendation math (one 5.0★ with 1 review loses to 4.7★ with 500); suspended/closed excluded. Include the explain summary in the report.

## Phase 6 — Orders, reviews, order events
**Tasks:** place order (all validations), owner transitions (accept/reject/preparing/ready) with conditional updates, user cancel, auto-cancel in the sweeper (`jobs/sweeper.js`), My Orders (`myRating`), order detail with per-role views, review endpoint with atomic rating update, owner reviews, demo review seed/clear, `order:new` and `order:status` events. Accepting an order calls an **assignment stub** (`assignmentService.start(orderId)` that just sets `assignment.state = SEARCHING` and logs) to be completed in Phase 8.
**Acceptance:** tampered prices are ignored; out-of-range and unavailable cases are rejected; invalid transitions return `409`; double review returns `409`; rating math is exact; clearing demo reviews restores real values.
**Tests:** placement validation matrix; transitions (valid and invalid, wrong owner); cancel rules; auto-cancel with short timers; parallel double-review race; atomic rating update; privacy of order views (owner sees no address/coordinates); socket events and room isolation.

## Phase 7 — Agents on demand and map endpoints
**Tasks:** `agentService.ensureAgents` (lock, cap, codes via `Counter`), spawn/clear admin endpoints, refresh endpoint (FREE only, rate limit), `GET /map`, `GET /map/demo-center`, `GET /admin/map`, `AssignmentEvent` model usage (log helper), events `agent:status`, `agents:refreshed`, `agents:removed`.
**Acceptance:** opening the map near a point yields exactly `AGENTS_PER_AREA` agents inside the square; concurrent calls never double-spawn; the global cap deletes the oldest FREE agents outside the square; refresh moves only FREE agents and keeps them inside the box.
**Tests:** spawn counts, concurrency lock, cap behavior, refresh invariants, `recentLog` geo filter, demo-center, role checks.

## Phase 8 — Assignment engine and delivery console API
**Tasks:** `assignmentService` exactly as spec 8.5 (start, candidates with `$near`, atomic lock, offer, decline/timeout, retry rounds, `NO_AGENT`, accept); timer registry (`jobs/timers.js`); recovery on start (`jobs/recovery.js`); delivery endpoints (`tasks`, `accept`, `decline`, `pickup`, `deliver`); admin `reassign`; cancel-while-offered handling; all socket events (`offer:new`, `offer:expired`, `task:removed`, `order:partner-assigned`, `order:assignment-state`, `agent:status`, `assignment:log`). Replace the Phase 6 stub.
**Acceptance:** nearest agent is offered first; decline → next nearest; timeout → next nearest; after all candidates decline a new round starts after the delay with the declined list cleared; after the last round the order becomes `NO_AGENT` and the admin can reassign; two parallel accepts → exactly one `200` and one `409`; one agent never holds two offers; cancel frees the agent; server restart recovers expired/active offers.
**Tests:** all of the above, plus pickup blocked until `READY` and `ASSIGNED`, deliver frees the agent and logs `DELIVERED`, event payloads and rooms, recovery routine with seeded inconsistent data, short-timer variants via env.

## Phase 9 — Client foundation
**Tasks:** create `client/` (Vite + React), ESLint/Prettier, `.env.example`; auth context and storage, axios client, role routes and guards, socket manager and hooks, layout/nav per role, toast, shared UI bits, public pages (`/login`, `/register`, `/claim`), forced password change page, `mapConfig.js`, client `geo.js` with tests.
**Acceptance:** each role logs in and lands on the right page; 401/403 handling works; socket connects with the token and reconnects; claim page works against the real server.
**Tests:** geo helpers, auth store, route guard behavior, API error mapping.

## Phase 10 — Client: user experience and the live map
**Tasks:** location flow (spec section 4 of the frontend doc), **LiveMap** exactly as specified (U at the exact center, pins, legend, event log, lines, refresh, recenter rules), dashboard, search page, restaurant page, cart, place order, My Orders with ratings, order tracking page with tracking map.
**Acceptance (manual checklist, record results in the report):**
1. Allow location → map centers on U; U is at the exact center at every zoom level; square outline visible; legend shows.
2. Deny location → panel with Search a place / Use demo location / Try again works.
3. Moving less than 100 m does not recenter; more than 100 m recenters, saves the address, and refetches.
4. R pins appear/disappear live when an owner goes live / closes / is suspended.
5. Refresh moves only free D pins; R pins never move; other open maps update.
6. An accepted order produces: D with ring → (decline) ring jumps to the next D → (accept) AD; the log tells the same story; the line is dashed then solid.
7. Delivered order → AD returns to D.
8. Rating a delivered order shows the stars and updates the restaurant rating; rating twice is blocked.
9. Resize/rotate keeps U centered.
**Tests:** event-log text builder, pin-state mapping, outside-the-box event filter, `MIN_MOVE_METERS` rule, countdown hook.

## Phase 11 — Client: owner, delivery console, admin
**Tasks:** all owner pages, delivery console with countdowns, admin tabs (restaurants, claims with the one-time temp password modal, agents, orders, demo, admin map).
**Acceptance:** full demo works end to end in a browser: customer sets location → owner claims → admin approves → owner sets profile/menu → Go Live → user sees R → user orders → owner accepts → delivery console receives the offer → decline → next → accept → owner preparing/ready → pickup → deliver → user rates.
**Tests:** countdown component, claim approve modal shows the password once, role-based nav, order status buttons by state.

## Phase 12 — Hardening and handover
**Tasks:** security review against spec section 9 (fix gaps); a server-side end-to-end test of the full lifecycle including two declines and a timeout; README (setup, env, scripts, demo walkthrough with the exact click path, data sources and OSM credits, the shared-delivery-login note); `docs/postman_collection.json`; confirm `.env.example` files are complete; confirm no secrets, no coordinates in logs, no git operations, no deployment files; run the whole suite and lint on both packages.
**Acceptance:** everything in "Definition of done" (spec section 13) is true; final report lists what could not be verified in this environment and what the user must run locally (Atlas connection, real Overpass import, browser geolocation).

---

## Global test checklist (must exist by the end)
JWT and RBAC; ownership; forced password change; claim → approve → login → go live; import idempotency; geo math; search filters, sort, pagination; recommendation math; order validation and transitions; auto-cancel; assignment nearest-first, decline, timeout, retry rounds, `NO_AGENT`; double-accept race; no double-offer; cancel frees agent; recovery; review uniqueness and atomic rating; demo review clear; socket auth and room isolation; client geo helpers and map logic.
