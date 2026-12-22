# Food Delivery — Project Specification

Version 1.0. This is the single source of truth. If another doc disagrees with this file, this file wins; record the conflict in `docs/ASSUMPTIONS.md`.

---

## 1. What we are building

A food-delivery system with a live map.

- **Real restaurants** come from OpenStreetMap (OSM). The server discovers them around the customer's saved location. Owners *claim* their restaurant, an admin verifies the claim, and the owner gets an individual login.
- **Users** see a **2×2 km square map centered on their live location** (pin **U** in the exact center), search nearby restaurants with filters, get recommendations, order, track the order live, and rate the restaurant after delivery. Their live location is saved as their delivery address.
- **Restaurant owners** manage the restaurant profile, menu, and orders (accept, reject, preparing, ready).
- **One shared delivery login** operates all delivery agents (D1, D2, …). When an owner accepts an order, the nearest free agent is *offered* the delivery. The person on the delivery console accepts or declines on behalf of that agent. A decline or a timeout moves the offer to the next nearest agent.
- **Admin** approves ownership claims, suspends restaurants, spawns agents, seeds demo reviews, views everything.
- Everything is **live over Socket.io**. No client polling for order or assignment state.
- The **map is display-only** (no clicking pins to do things). Pins: **U** (user), **R** (live restaurant), **D** (free agent), **D with pulsing ring** (offer pending), **AD** (agent on delivery). Only two buttons act on the map: *Refresh agents* and *Update my location*.

## 2. Scope

**In scope:** server, client, automated tests, local scripts, docs, Postman collection.

**Out of scope (do not build):** payments; push/email/SMS; deployment of any kind (no Docker, CI, hosting config); git operations; per-agent logins (the shared delivery login is a deliberate demo shortcut); multi-server scaling; real GPS streaming from agents; image uploads; internationalization.

## 3. Tech stack and layout

**Server:** Node.js 20+ (ES modules), Express, Mongoose, Socket.io, jsonwebtoken, bcryptjs, Joi, helmet, cors, express-rate-limit, dotenv, morgan, nodemon (dev).
**Server tests:** Vitest, Supertest, mongodb-memory-server, socket.io-client. (Vitest rather than Jest because of native ES module support.)
**Client:** React 18, Vite, react-router, axios, leaflet, react-leaflet, socket.io-client. Plain CSS only (no UI framework). Client tests: Vitest + React Testing Library for map helpers and critical components.
**Quality:** ESLint + Prettier in both packages. npm only. If the machine has an older Node than 20, say so in Phase 0.

```
food-delivery/
  AGENTS.md
  docs/                      (these specs, plus ASSUMPTIONS.md, IMPLEMENTATION_PLAN.md)
  fixtures/
    overpass-sample.json     (supplied by the user; real Overpass response)
  server/
    package.json  .env.example  .gitignore
    src/
      config/      env.js  db.js
      models/      User Restaurant ClaimRequest MenuItem DeliveryAgent Order
                   AssignmentEvent Review AreaImport GeoCache Counter
      routes/      auth claims restaurants owner orders delivery map admin geo me health
      controllers/
      services/    authService claimService importService overpassClient nominatimService
                   searchService recommendationService orderService assignmentService
                   agentService reviewService mapService
      middleware/  auth requireRole requireOwnership mustChangePasswordGate validate
                   rateLimiters sanitize errorHandler notFound
      sockets/     index.js rooms.js realtime.js (emit helpers)
      jobs/        timers.js sweeper.js recovery.js
      utils/       geo.js httpError.js asyncHandler.js logger.js ids.js passwords.js
      app.js  server.js
    scripts/       genSecret.js seed.js explain.js
    tests/
  client/
    package.json  .env.example  .gitignore
    src/  api/  auth/  socket/  map/  pages/{public,user,owner,delivery,admin}/
          components/  hooks/  utils/  styles/  App.jsx  main.jsx
```

## 4. Roles, accounts, permissions

| Role | How the account exists | Powers |
|---|---|---|
| `user` | Self register (`POST /api/auth/register`). Public sign-up can only create this role. | Search, order, track, rate, see map, save address |
| `restaurant` | **Created by the system when an admin approves a claim.** Random temporary password shown once to the admin. `mustChangePassword = true`. | Only **their own** restaurant: profile, menu, orders, reviews (read-only) |
| `delivery` | **One shared account**, created by the seed script. | Delivery console: see offers, accept/decline, pickup, deliver — for any agent |
| `admin` | Created by the seed script. | Everything administrative |

Every protected route checks **role** and, where relevant, **ownership** (`restaurant.owner === req.user.id`, `order.customer === req.user.id`). Role alone is never enough.

| Capability | user | restaurant | delivery | admin |
|---|:-:|:-:|:-:|:-:|
| Register / login | ✓ | ✓ | ✓ | ✓ |
| Save delivery address, nearby search, recommendations | ✓ | | | |
| Place / cancel / list own orders, rate delivered orders | ✓ | | | |
| View user map, refresh agents | ✓ | | | ✓ |
| Edit own restaurant profile, menu, open/closed, Go Live | | ✓ (own) | | |
| Accept / reject / preparing / ready on own orders | | ✓ (own) | | |
| See offers, accept/decline, pickup, deliver | | | ✓ | |
| Approve/reject claims, suspend, spawn agents, seed demo reviews, reassign, view all | | | | ✓ |
| Submit a claim | public (no login) | | | |

## 5. State machines

**Restaurant status**
```
UNCLAIMED --(claim submitted)--> PENDING_CLAIM --(admin approves)--> APPROVED --(owner Go Live)--> ACTIVE
PENDING_CLAIM --(admin rejects)--> UNCLAIMED
any --(admin suspends)--> SUSPENDED --(admin unsuspends)--> ACTIVE if owner exists and profile complete, else APPROVED
```
Visible to users (search, recommendations, user map) only when `status = ACTIVE` **and** `isOpen = true`.

**Order status** (changed only by conditional atomic updates that check the expected current status)
```
PLACED --owner accept--> ACCEPTED --owner preparing--> PREPARING --owner ready--> READY
READY --delivery pickup--> PICKED_UP --delivery deliver--> DELIVERED
PLACED --owner reject--> REJECTED
PLACED|ACCEPTED --user cancel--> CANCELLED
PLACED --auto (no owner response within ORDER_ACCEPT_TIMEOUT_MINUTES)--> CANCELLED
```
Pickup is allowed only if the order is `READY` **and** `assignment.state = ASSIGNED`.

**Agent status:** `FREE` → `OFFERED` (offer pending) → `BUSY` (accepted) → `FREE` (delivered). `OFFERED` → `FREE` on decline, timeout, or order cancel.

**Assignment state (on the order):** `IDLE` → `SEARCHING` → `OFFERED` → `ASSIGNED`; `OFFERED` → `SEARCHING` on decline/timeout; `SEARCHING` → `NO_AGENT` after the last round fails.

**Claim status:** `PENDING` → `APPROVED` | `REJECTED`.

## 6. Data models

Common: all documents have `createdAt`, `updatedAt` (Mongoose timestamps). Locations are **GeoJSON Point `{ type: "Point", coordinates: [lng, lat] }`**. **Longitude first.** Validate lat in [-90, 90] and lng in [-180, 180], finite numbers. Names below are Mongoose model names.

### User
`name` (2–60), `email` (unique, lowercase), `passwordHash`, `role` (enum), `mustChangePassword` (bool, default false), `isActive` (bool, default true), `deliveryAddress` `{ location (Point, optional), text, note, updatedAt }`.
Indexes: unique `{email}`. **No geo index** on `deliveryAddress.location`.

### Restaurant
`name`, `osmType` (`node`|`way`), `osmId` (Number), `location` (Point, required), `osmCuisine` (string hint, may be empty), `owner` (User id or null), `status` (enum), `description` (≤500), `cuisines` ([string], lowercase, trimmed), `priceForTwo` (Number ≥ 0), `avgDeliveryTime` (minutes, Number ≥ 0), `isOpen` (bool, default false), `ratingSum` (default 0), `ratingCount` (default 0), `rating` (Number, default 0; always `round(ratingSum/ratingCount, 2)` or 0), `importId` (optional legacy AreaImport id).
Indexes:
- unique `{osmType:1, osmId:1}`
- geo compound `{status:1, isOpen:1, location:'2dsphere'}`
- ESR compounds: `{status:1, isOpen:1, cuisines:1, rating:-1}`, `{status:1, isOpen:1, priceForTwo:1, rating:-1}`, `{status:1, isOpen:1, avgDeliveryTime:1, rating:-1}`
- text `{name:'text', cuisines:'text'}`
- partial unique `{owner:1}` where `owner` is an ObjectId (one owner = one restaurant)

### ClaimRequest
`restaurant`, `ownerName`, `ownerEmail` (lowercase), `phone`, `note` (≤300), `status` (enum), `reviewedBy`, `reviewedAt`, `createdUser`.
Indexes: `{restaurant:1, status:1}`; partial unique `{restaurant:1}` where `status = 'PENDING'`.

### MenuItem
`restaurant`, `name`, `description`, `price` (≥ 0), `category`, `isVeg` (bool), `isAvailable` (default true). Index `{restaurant:1, isAvailable:1}`.

### DeliveryAgent
`code` (unique, "D1", "D2", …, generated with the `Counter` model), `location` (Point, required), `status` (`FREE|OFFERED|BUSY`, default FREE), `currentOrder` (Order id or null), `isDemo` (true).
Indexes: unique `{code:1}`; `{status:1, location:'2dsphere'}`.

### Order
`customer`, `restaurant`, `items` `[{ menuItem, name, price, qty }]` (**snapshot**), `totalAmount`, `addressText`, `addressNote`, `deliveryLocation` (Point, snapshot of user's saved address), `status` (enum), `statusHistory` `[{ status, at, by }]` (`by` = role or `system`), `cancelReason`, `reviewed` (bool),
`assignment`: `{ state, pendingAgent, assignedAgent, offerExpiresAt, declinedAgents: [agent ids], round (Number), nextRetryAt }`.
Indexes: `{customer:1, createdAt:-1}`, `{restaurant:1, status:1, createdAt:-1}`, `{status:1, createdAt:1}`, `{'assignment.state':1, 'assignment.offerExpiresAt':1}`.

### AssignmentEvent
`order`, `orderShortId` (last 6 hex chars uppercased), `agent`, `agentCode`, `restaurantName`, `restaurantLocation` (Point), `type` (`OFFERED|DECLINED|TIMEOUT|ACCEPTED|NO_AGENT|CANCELLED|DELIVERED`), `distanceMeters`, `at`.
Indexes: `{at:-1}`, `{order:1, at:1}`, `{restaurantLocation:'2dsphere'}`.

### Review
`user` (nullable for demo), `restaurant`, `order` (nullable for demo), `rating` (integer 1–5), `comment` (≤500), `isDemo` (bool).
Indexes: **partial unique** `{order:1}` where `order` is an ObjectId; `{restaurant:1, createdAt:-1}`.

### AreaImport (historical admin records only)
`center` (Point), `sideKm`, `bbox` `{south, west, north, east}`, `source` (`overpass`|`file`), `found`, `imported`, `updated`, `skipped`, `importedBy`, `raw` (array of raw elements, `select: false`).

### GeoCache
`key` (unique), `value` (object), `expiresAt` (TTL index, expireAfterSeconds 0).

### Counter
`_id` (string), `seq` (Number). Use atomic `$inc` upsert for agent codes.

## 7. Geo and location services

### 7.1 Geometry helpers (`server/src/utils/geo.js`, mirrored in `client/src/utils/geo.js`)
- `KM_PER_DEG_LAT = 111.32`.
- `boxFromCenter(lat, lng, sideKm)` → `{south, west, north, east}`. `half = sideKm/2`; `dLat = half / 111.32`; `dLng = half / (111.32 * cos(lat in radians))`. Reject `|lat| > 85`.
- `isPointInBox(lat, lng, box)`.
- `randomPointInBox(box, rng = Math.random)` → uniform random `{lat, lng}` inside the box.
- `haversineMeters(a, b)`.
- `toPoint(lat, lng)` → GeoJSON Point; `fromPoint(point)` → `{lat, lng}`.
- `boxPolygon(box)` → GeoJSON Polygon ring in **counter-clockwise** order: `[W,S] → [E,S] → [E,N] → [W,N] → [W,S]`.
- **Leaflet uses `[lat, lng]`, MongoDB uses `[lng, lat]`.** Convert only through these helpers; never swap inline.

Required geo tests: at lat 0 and at lat 60, the box width and height both measure `sideKm` within 1% by haversine; `randomPointInBox` always lands inside; `isPointInBox` edge cases; `boxPolygon` is closed and counter-clockwise.

### 7.2 Overpass — automatic customer discovery
- URL from `OVERPASS_URL`. POST `application/x-www-form-urlencoded` body `data=<query>`; header `User-Agent` from `NOMINATIM_USER_AGENT`; client timeout 40 s.
- Bounding-box order in Overpass is **south, west, north, east**. Query:
```
[out:json][timeout:25];
(
  node["amenity"~"restaurant|fast_food|cafe"](S,W,N,E);
  way["amenity"~"restaurant|fast_food|cafe"](S,W,N,E);
);
out center;
```
- Response: `elements[]`. For `type: "node"` use `lat`/`lon`. For `type: "way"` use `center.lat`/`center.lon`. Name in `tags.name`; cuisine hint in `tags.cuisine`.
- **Cleaning rules:** drop entries without a `tags.name` (trimmed, ≥ 2 chars); drop points outside the bbox; hint = first value of `tags.cuisine` split on `;`, lowercased; unique key = `(osmType, osmId)`.
- **Import = upsert** keyed by `(osmType, osmId)` using `$setOnInsert` for all fields, so re-importing **never overwrites** location, owner, status, or owner-edited data. New restaurants: `status UNCLAIMED`, `owner null`, `isOpen false`, rating fields 0.
- After a customer selects GPS or a place, Home requests discovery for the saved center. Only the server contacts Overpass. Demo centers skip discovery.
- Cache successful exact squares in memory for 24 hours (up to 500 entries). Share concurrent identical requests. Allow two distinct lookups in flight and 10 requests per minute per customer. Failures leave stored map data available.
- No manual import or new AreaImport history. Existing records remain intact.

### 7.3 Nominatim (address text and place search) — server only
- Base URL from `NOMINATIM_BASE_URL`. Header `User-Agent` from `NOMINATIM_USER_AGENT` (required).
- Reverse: `GET /reverse?format=jsonv2&lat=..&lon=..&zoom=18`. Search: `GET /search?format=jsonv2&q=..&limit=5`.
- **Max 1 request per second**: a single in-process queue enforces `NOMINATIM_MIN_INTERVAL_MS` (default 1100) between calls. **No type-ahead/autocomplete**; search runs only on an explicit button press.
- Cache reverse results in `GeoCache` (key = lat/lng rounded to 4 decimals, TTL `GEO_CACHE_TTL_DAYS`). Cache place searches by normalized query.
- Client timeout 8 s. On any failure, fall back to text `Live location (<lat 5dp>, <lng 5dp>)` and never fail the main request because of Nominatim.
- Saving an address waits at most 3 s for the reverse lookup, then uses the fallback text.

### 7.4 Map tiles and browser location (client)
- Tiles from `VITE_OSM_TILE_URL` (default `https://tile.openstreetmap.org/{z}/{x}/{y}.png`) with attribution `&copy; OpenStreetMap contributors`. Tiles are for development and demo use.
- Browser Geolocation API: `enableHighAccuracy: true`, `timeout: 10000`, `maximumAge: 60000`. Needs HTTPS or localhost.
- No API keys are needed for any of these services.

## 8. Business rules

### 8.1 Authentication
- Register: `name`, `email`, `password` (min 8 chars, at least one letter and one digit). Role is always `user`. bcrypt with `BCRYPT_ROUNDS`.
- Login: generic failure message `Invalid email or password` (no user enumeration). Returns a JWT and the user object.
- JWT payload: `sub` (user id), `role`, `iat`, `exp` (`JWT_EXPIRES_IN`). Signed with `JWT_SECRET` (HS256).
- Auth middleware: verify token, **load the user from the DB on every request**, reject if missing or `isActive = false`, and use the **role from the DB**, not from the token.
- `mustChangePasswordGate`: while `mustChangePassword = true`, every authenticated route except `POST /api/auth/change-password` and `GET /api/auth/me` returns `403 PASSWORD_CHANGE_REQUIRED`.
- JWT secret: if `JWT_SECRET` is empty and `NODE_ENV != production`, generate a strong random secret (≥ 32 random bytes, hex), append it to the local `.env` (create if needed), and log only a notice (never the value). In production mode, refuse to start without it. `npm run gen:secret` does the same on demand.
- Socket handshake uses the same JWT in `auth.token`.

### 8.2 Restaurant onboarding
1. **Automatic customer discovery**: section 7.2.
2. **Claim list** (public): `GET /api/claims/restaurants?q=` returns up to 50 `UNCLAIMED` restaurants (`id`, `name`), name search is a case-insensitive escaped regex. Rate-limited.
3. **Claim submit** (public, rate-limited): restaurant must be `UNCLAIMED`, taken with an atomic conditional update to `PENDING_CLAIM`. If the email already belongs to a user → `409 EMAIL_IN_USE`. Creates a `ClaimRequest` (`PENDING`). Emits `claim:new` to the `admin` room.
4. **Approve** (admin): conditional checks (claim `PENDING`, restaurant `PENDING_CLAIM`). Create the `restaurant` user with a **random 16-character temporary password** (hashed), `mustChangePassword = true`. Set `restaurant.owner`, status `APPROVED`. Mark claim `APPROVED` with `createdUser`. Return `tempPassword` **once** in this response only; never store or log it. No transactions: create the user first, and if the restaurant update fails, delete the user and return an error.
5. **Reject** (admin): claim `REJECTED`; restaurant back to `UNCLAIMED`.
6. **Owner setup**: forced password change → profile (`description`, `cuisines`, `priceForTwo`, `avgDeliveryTime`) → menu items. The OSM cuisine hint is shown as a suggestion only.
7. **Go Live**: requires status `APPROVED` (or already `ACTIVE`), ≥ 1 cuisine, `priceForTwo > 0`, `avgDeliveryTime > 0`, and ≥ 1 available menu item; else `400 PROFILE_INCOMPLETE` with details. Sets `status ACTIVE`, `isOpen true`.
8. **Open/closed toggle** (owner, ACTIVE only). **Suspend/unsuspend** (admin).
9. Emit `restaurant:live` (when it becomes visible: ACTIVE and open) or `restaurant:hidden` (otherwise) to rooms `map` and `admin`.
10. Location is saved once at import and **never edited**.
11. Owners never set `rating` or `ratingCount`. Ratings come only from customers (8.7).

### 8.3 Search and recommendation
Location source: `lat`/`lng` query params, else the user's saved delivery address, else `400 LOCATION_REQUIRED`.

**Search** `GET /api/restaurants` with optional `cuisine` (comma list, lowercased), `minRating`, `maxPrice`, `maxTime`, `q`, `sort` (`distance` default | `rating` | `time` | `price`), `page`, `limit` (1–50, default 10).
Pipeline (aggregation):
1. `$geoNear` **first stage**: `near` user point, `distanceField: distanceMeters`, `maxDistance: SEARCH_MAX_DISTANCE_M` (default 1500, covers the square's corner), `query: { status: 'ACTIVE', isOpen: true, + filters }`. Filters: `cuisines: {$in}`, `rating: {$gte}`, `priceForTwo: {$lte}`, `avgDeliveryTime: {$lte}`.
2. `$match` keeps only points **inside the user's square** (compare `location.coordinates.0` to west/east and `.1` to south/north).
3. If `q`: `$match` on `name` with an escaped, case-insensitive regex. (`$text` cannot combine with `$geoNear`.)
4. `$sort` by the chosen key (ties: distance), then `$facet` for `data` (skip/limit) and `total`.
Unrated restaurants (`ratingCount = 0`) are excluded when `minRating > 0`; otherwise shown with a "New" badge (client).

**Recommended** `GET /api/restaurants/recommended`: `$geoNear` + square filter (ACTIVE, open) → `$addFields` weighted score → sort by score desc, then distance asc → limit 10.
`score = (v / (v + m)) * R + (m / (v + m)) * C` where `v = ratingCount`, `R = rating`, `m = RECO_MIN_VOTES` (20), `C = RECO_GLOBAL_AVG` (3.5). Unrated restaurants therefore score exactly `C`.

`scripts/explain.js` prints, for the main queries on seeded data, the winning plan stage names (expect `IXSCAN`/geo index usage, not `COLLSCAN`) and docs examined. Keep the output in the Phase 5 report.

### 8.4 Orders
- **Delivery address:** `PUT /api/me/address` `{ lat, lng, note? }` saves `{ location, text, note, updatedAt }` (latest only, overwrites, no history). `DELETE` removes it.
- **Place order** `POST /api/orders` `{ restaurantId, items: [{ menuItemId, qty }], addressNote? }`:
  - Needs a saved address, else `400 ADDRESS_REQUIRED`.
  - Restaurant must be `ACTIVE` and open, else `409 RESTAURANT_NOT_AVAILABLE`.
  - Restaurant must lie **inside the 2×2 km square around the saved delivery location**, else `400 RESTAURANT_OUT_OF_RANGE`.
  - Items must belong to that restaurant and be available; `qty` 1–20; at most 30 total units.
  - **Recompute prices from the DB**; `totalAmount = Σ price × qty`, rounded to 2 decimals.
  - Snapshot item names/prices and the address into the order. Status `PLACED`, `assignment.state IDLE`.
  - Call `ensureAgents(square around the delivery location)`.
  - Emit `order:new` to `restaurant:<restaurantId>`.
- **Owner transitions** (accept, reject, preparing, ready) use conditional atomic updates; a mismatch is `409 INVALID_TRANSITION`. **Accept starts assignment.** Reject frees any agent state (none exists yet at PLACED).
- **Delivery transitions:** pickup (`READY` → `PICKED_UP`, requires `assignment.state = ASSIGNED`), deliver (`PICKED_UP` → `DELIVERED`, agent → `FREE`, `currentOrder` null, log `DELIVERED`).
- **User cancel** (only `PLACED` or `ACCEPTED`): cancel timers; if an agent is `OFFERED`/`BUSY` for it, free the agent; set `CANCELLED`; log `CANCELLED`; emit events.
- **Auto-cancel:** orders still `PLACED` after `ORDER_ACCEPT_TIMEOUT_MINUTES` become `CANCELLED` (`cancelReason: RESTAURANT_NO_RESPONSE`), checked by the sweeper (section 8.8).
- **Visibility:** users see only their own orders. Owners see orders of their own restaurant, with the customer's **first name**, items, and total, but **no address and no coordinates**. The delivery console sees address text and note only **after accepting** an offer, never coordinates. Admin sees everything.
- Order short id = last 6 hex chars of the id, uppercased.

### 8.5 Agents and assignment (core logic)
**Agents on demand — `ensureAgents(box, n = AGENTS_PER_AREA)`:**
- Count agents inside `box` with `$geoWithin` on `boxPolygon(box)`.
- Spawn the missing ones at random points inside the box (`randomPointInBox`), `status FREE`, `isDemo true`, codes from `Counter`.
- Respect `AGENTS_GLOBAL_CAP`: if the total would exceed it, delete the oldest `FREE` agents outside `box` first; if still over, spawn fewer.
- Serialize with an in-process lock so concurrent calls do not double-spawn.
- Emit `agents:refreshed` with the new agents (clients upsert by id) and `agents:removed` for deleted ones.

**Refresh** `POST /api/map/refresh-agents` `{lat, lng}`: box from the point; move **only `FREE`** agents inside the box to new random points inside the box; respond with the changed agents; emit `agents:refreshed`. `OFFERED` and `BUSY` agents never move. Rate limit: 1 request per 2 s per user.

**Assignment** (runs when the owner accepts; all state changes are single-document conditional updates):
1. **Start:** set `assignment.state = SEARCHING`, `round = 1`, `declinedAgents = []`.
2. **Candidates:** `DeliveryAgent.find({ status: 'FREE', _id: { $nin: declinedAgents }, location: { $near: { $geometry: restaurant.location, $maxDistance: ASSIGN_MAX_DISTANCE_M } } }).limit(5)`. Distance for logs by `haversineMeters`.
3. **Lock one:** for each candidate in order, `findOneAndUpdate({ _id, status: 'FREE' }, { status: 'OFFERED', currentOrder: order._id })`. The first success wins; this prevents one agent being offered two orders.
4. **Offer:** conditionally update the order `{ _id, status in [ACCEPTED, PREPARING, READY], 'assignment.state': 'SEARCHING' }` → `assignment.state = OFFERED`, `pendingAgent`, `offerExpiresAt = now + OFFER_TIMEOUT_SECONDS`. If that update matches nothing (order cancelled meanwhile), release the agent to `FREE` and stop. Log `OFFERED` (with distance). Emit `offer:new` to room `delivery`, `agent:status` and `assignment:log` to room `map`. Register an in-memory timer for the expiry.
5. **Decline or timeout** `declineOffer(orderId, agentId, reason)`: conditionally update the order `{ _id, 'assignment.state': 'OFFERED', 'assignment.pendingAgent': agentId }` → `SEARCHING`, `pendingAgent null`, `offerExpiresAt null`, push agent to `declinedAgents`. If it matches nothing, return `409 OFFER_EXPIRED` (already handled). Then release the agent: `{ _id: agentId, status: 'OFFERED', currentOrder: orderId }` → `FREE`, `currentOrder null`. Log `DECLINED` or `TIMEOUT`. Emit `offer:expired` and `agent:status`/`assignment:log`. Clear the timer. **Go back to step 2** (the ring moves to the next nearest agent).
6. **No candidates:** if the current round finds nobody, and `round < MAX_ASSIGN_RETRIES`: `round++`, `nextRetryAt = now + ASSIGN_RETRY_DELAY_SECONDS`, **clear `declinedAgents`**, schedule a retry timer. After the last round: `assignment.state = NO_AGENT`, log `NO_AGENT`, emit `order:assignment-state` to the customer and `assignment:log` to `map`, and notify `admin`. Admin can re-run assignment with `POST /api/admin/orders/:id/reassign`.
7. **Accept** `acceptOffer(orderId, agentId)`: conditionally update the order `{ _id, 'assignment.state': 'OFFERED', 'assignment.pendingAgent': agentId, 'assignment.offerExpiresAt': { $gt: now } }` → `ASSIGNED`, `assignedAgent = agentId`, `pendingAgent null`. No match → `409 OFFER_EXPIRED`. Then agent `{ _id, status: 'OFFERED', currentOrder }` → `BUSY`. Clear timer. Log `ACCEPTED`. Emit `order:partner-assigned` (order room), `agent:status` and `assignment:log` (map).
8. **Two console tabs on the shared login:** the first action wins; the second gets `409 OFFER_EXPIRED`.
9. The candidate search uses the **restaurant's** location, never the customer's.

### 8.6 Map data
- `GET /api/map?lat&lng` (user, admin): calls `ensureAgents`, returns `{ center, sideKm, box, restaurants, agents, recentLog }`. Restaurants: ACTIVE and open inside the box. Agents: all statuses inside the box. `recentLog`: last 20 `AssignmentEvent`s whose `restaurantLocation` is inside the box (`$geoWithin`).
- `GET /api/map/demo-center` (user, admin): returns the location of the most recently activated ACTIVE restaurant, else `404 NO_ACTIVE_RESTAURANTS`.
- `GET /api/admin/map` (admin): all restaurants with status (up to 1000) and all agents; the admin map is free pan/zoom and colors restaurant markers by status.
- The user map shows **only ACTIVE and open** restaurants.

### 8.7 Reviews and ratings
- **Rate** `POST /api/orders/:id/review` `{ rating (int 1–5), comment? }` (user). Order must belong to the caller and be `DELIVERED`. The partial unique index on `Review.order` makes a duplicate fail with `409 ALREADY_REVIEWED` (also pre-check).
- **Update the restaurant atomically in one update** using an aggregation-pipeline update: add `rating` to `ratingSum`, add 1 to `ratingCount`, then set `rating = round(ratingSum / ratingCount, 2)`. If this update fails after the review was inserted, delete the review and return an error. Set `order.reviewed = true`.
- Owners can read their reviews (`GET /api/owner/reviews`) but cannot edit or delete them. No edit of a rating after submit.
- **Demo reviews** (admin): `POST /api/admin/demo/seed-reviews` creates 3–30 random reviews per ACTIVE restaurant (ratings skewed toward 3–5, `isDemo true`, no user, no order) and applies them to the sums. `DELETE /api/admin/demo/reviews` deletes demo reviews and **recomputes** `ratingSum`, `ratingCount`, `rating` from the remaining real reviews.

### 8.8 Timers, sweeper, recovery
- In-memory timer registry keyed by order id (offer expiry, assignment retry). Clear on accept, cancel, and completion.
- **Sweeper** every `SWEEP_INTERVAL_SECONDS`: auto-cancel stale `PLACED` orders; expire `OFFERED` assignments whose `offerExpiresAt` has passed and that have no timer; start retries whose `nextRetryAt` has passed.
- **Recovery on server start:** (a) re-register timers for orders in `OFFERED` with a future expiry, and expire those already past; (b) re-schedule `SEARCHING` retries; (c) agents `OFFERED`/`BUSY` whose order is missing, terminal, or no longer points to them → `FREE`; (d) run one sweeper pass.
- Timers are configurable via env so tests can use very short values.

## 9. Security and privacy
- Passwords hashed with bcrypt. Secrets only in `.env`. `.env.example` has placeholders only.
- Helmet; CORS allows only `CLIENT_ORIGIN`; JSON body limit 100 KB; a small sanitizer rejects any request body/query key that starts with `$` or contains `.`; Joi validation with `stripUnknown` on every route.
- Rate limits: global per IP (`RATE_LIMIT_MAX` per `RATE_LIMIT_WINDOW_MINUTES`); login 10 per 15 min per IP; claims 5 per hour per IP; `POST /api/geo/search` 10 per minute per user; refresh 1 per 2 s per user; `POST /api/orders` 10 per minute per user.
- Logging: `morgan` logs method, **path without query string**, status, time. Never log bodies, tokens, passwords, or coordinates.
- Delivery address: latest only, overwritten, deletable, never logged; the UI explains why location is requested.
- Public sign-up can create only `user`. Temp passwords are shown once and never stored in plain text.
- The shared delivery login is a **demo shortcut**; the README must say so. The design keeps `DeliveryAgent` separate from `User`, so linking a user per agent later needs no redesign.
- Data sources: OSM credit stays visible on the map and in the README.

## 10. Configuration (server `.env`)

| Variable | Default | Meaning |
|---|---|---|
| `NODE_ENV` | development | |
| `PORT` | 5000 | |
| `CLIENT_ORIGIN` | http://localhost:5173 | Allowed CORS origin and Socket.io origin |
| `MONGO_URI` | (user fills) | Atlas or local connection string |
| `MONGO_DB_NAME` | fooddelivery | |
| `JWT_SECRET` | (generated) | See 8.1 |
| `JWT_EXPIRES_IN` | 1d | |
| `BCRYPT_ROUNDS` | 10 | |
| `SEED_ADMIN_EMAIL` | admin@demo.local | Seed account email |
| `SEED_DELIVERY_EMAIL` | delivery@demo.local | Shared delivery account email |
| `OVERPASS_URL` | https://overpass-api.de/api/interpreter | |
| `NOMINATIM_BASE_URL` | https://nominatim.openstreetmap.org | |
| `NOMINATIM_USER_AGENT` | FoodDeliveryDemo/1.0 (YOUR_EMAIL_HERE) | Required identifying agent |
| `NOMINATIM_MIN_INTERVAL_MS` | 1100 | |
| `GEO_CACHE_TTL_DAYS` | 30 | |
| `MAP_SIDE_KM` | 2 | |
| `SEARCH_MAX_DISTANCE_M` | 1500 | `$geoNear` radius |
| `ASSIGN_MAX_DISTANCE_M` | 3000 | Agent search radius from the restaurant |
| `OFFER_TIMEOUT_SECONDS` | 60 | |
| `ASSIGN_RETRY_DELAY_SECONDS` | 20 | |
| `MAX_ASSIGN_RETRIES` | 3 | Total assignment rounds |
| `ORDER_ACCEPT_TIMEOUT_MINUTES` | 5 | |
| `SWEEP_INTERVAL_SECONDS` | 30 | |
| `AGENTS_PER_AREA` | 8 | |
| `AGENTS_GLOBAL_CAP` | 200 | |
| `RECO_MIN_VOTES` | 20 | |
| `RECO_GLOBAL_AVG` | 3.5 | |
| `RATE_LIMIT_WINDOW_MINUTES` | 15 | |
| `RATE_LIMIT_MAX` | 100 | |

Client `.env`: `VITE_API_URL`, `VITE_SOCKET_URL`, `VITE_OSM_TILE_URL`, `VITE_MAP_SIDE_KM`, `VITE_MIN_MOVE_METERS` (100), `VITE_CURRENCY_SYMBOL`.
Validate env at startup (fail fast with a clear list of what is missing).

## 11. Scripts and seeds

Server `package.json` scripts: `dev`, `start`, `test`, `lint`, `format`, `gen:secret`, `seed`, `explain`.

**`seed`** (idempotent): creates the admin and the shared delivery account if missing, with **randomly generated strong passwords** printed **once** to the terminal and written to `server/.seed-credentials.txt` (gitignored). Never hard-code passwords anywhere. On re-run, do not regenerate existing passwords. Option `--reset-passwords` regenerates and prints them.
Demo menu templates live in `server/src/data/menuTemplates.js` (cuisines such as indian, chinese, italian, pizza, burger, cafe, biryani, south indian, dessert; 10–15 generic dishes each with price ranges). Owners may start from a template with one button on the menu page ("Add sample menu").

## 12. Testing strategy
- Vitest + Supertest + `mongodb-memory-server` (real mongod; geo queries need it). Socket tests use `socket.io-client` against an ephemeral port.
- Tests use short timers via env overrides. Mock Overpass and Nominatim HTTP. Use factories for users, restaurants, agents, orders.
- Must-have coverage: JWT auth, RBAC and ownership (wrong role, wrong owner), forced password change gate, claim → approve → owner login → go live, import upsert idempotency (using `fixtures/overpass-sample.json`), geo helpers, nearby search filters and pagination, recommendation ordering, order placement validation (out of range, unavailable item, tampered price), all order transitions and invalid ones, auto-cancel, **assignment**: nearest-first, decline → next nearest, timeout → next, round retry with cleared declined list, `NO_AGENT`, **double-accept race** (parallel requests, exactly one wins), agent never double-offered, cancel while offered frees the agent, recovery on start, review uniqueness and atomic rating math, demo review seed/clear, socket auth and room isolation (user cannot join someone else's order room).

## 13. Definition of done
- All phases in `docs/PHASES.md` completed in order, each with passing tests and clean lint.
- `README.md` (root) explains setup, env, scripts, the demo walkthrough, the data sources and credits, and the demo-shortcut notes.
- `server/.env.example`, `client/.env.example`, a Postman collection (`docs/postman_collection.json`), and `docs/ASSUMPTIONS.md` exist.
- No secrets, no coordinates in logs, no git operations, no deployment files.
