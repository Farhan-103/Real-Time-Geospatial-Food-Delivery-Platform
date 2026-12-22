# Frontend and Map Specification

React 18 + Vite + react-router + axios + leaflet + react-leaflet + socket.io-client. Plain CSS. Simple, clean, mobile-friendly UI. Every screen has loading, empty, and error states. Use a toast component for errors and confirmations. Currency symbol from `VITE_CURRENCY_SYMBOL`. Labels on all inputs; keyboard-usable buttons.

## 1. App foundations

- **Auth store:** token in `sessionStorage` (so each browser tab can be a different user), user object in React context. Logout clears both and disconnects the socket.
- **API client:** one axios instance with base URL `VITE_API_URL`; interceptor adds `Authorization: Bearer`; on `401` clear session and go to `/login`; on `403 PASSWORD_CHANGE_REQUIRED` go to `/owner/change-password`. Unwrap `{ data }` and surface `{ error }` messages.
- **Route guards by role:** `user`, `restaurant`, `delivery`, `admin`. Unknown role → login. After login, redirect by role: user `/`, restaurant `/owner/orders` (or the forced password page), delivery `/delivery`, admin `/admin`.
- **Socket manager:** one connection created after login (`auth: { token }`), destroyed on logout. Exposes `on/off`, `emitWithAck`. On every `connect`, run registered "rejoin" callbacks (`map:join`, `order:track`) and trigger a data refetch for the active screen.
- **Hooks:** `useAuth`, `useSocketEvent(name, handler)`, `useGeolocation`, `useMapData(center)`.
- **Utilities:** `geo.js` mirrors the server helpers (`boxFromCenter`, `isPointInBox`, `haversineMeters`). Leaflet takes `[lat, lng]`; the API uses `{lat, lng}`; never use GeoJSON on the client.

## 2. Pages by role

### Public
- `/login`, `/register` (creates a `user`).
- `/claim`: restaurant owner claim page (no login). Name search box → list of unclaimed restaurants → pick one → form (owner name, email, phone, note) → success message "Your claim is pending admin approval."

### User
- `/` **Dashboard:** location panel (section 4), the **LiveMap** (section 3) with legend, event log, and buttons *Refresh agents* and *Update my location*, plus a "Recommended near you" strip (from `/restaurants/recommended`).
- `/search`: filter bar (cuisine multi-select, min rating, max price, max delivery time, name, sort) + paginated results with distance ("1.2 km"), rating (or a **New** badge when `ratingCount = 0`), price for two, delivery time.
- `/restaurants/:id`: details, rating summary, latest reviews, menu grouped by category, add-to-cart.
- `/cart`: items, quantities, total, delivery address (text + editable note), **Place order**. The cart holds one restaurant at a time (switching asks for confirmation). Cart lives in React state mirrored to `sessionStorage`.
- `/orders` **My Orders:** list of the user's orders. Each `DELIVERED` order shows **Rate this restaurant** (1–5 stars + optional comment). After submitting, it shows the given stars read-only. Other statuses show a status badge.
- `/orders/:id` **Order tracking:** status stepper (Placed → Accepted → Preparing → Ready → On the way → Delivered), assignment info ("Finding a delivery partner…", "Partner D3 assigned", "No partner available yet"), cancel button while cancellable, and a small tracking map (section 3, mode `tracking`). Updates live from socket events.

### Owner (`restaurant`)
- `/owner/change-password` (forced when required; nothing else is reachable until done).
- `/owner/profile`: description, cuisines (chips, OSM hint shown as a suggestion), price for two, average delivery time, open/closed toggle (once ACTIVE), **Go Live** button with a checklist of what is missing. Status badge visible.
- `/owner/menu`: table + form (add, edit, delete, availability toggle), **Add sample menu** button.
- `/owner/orders`: live incoming orders (new orders appear instantly via `order:new` with a sound-free visual highlight), tabs by status, buttons **Accept / Reject** (PLACED), **Preparing** (ACCEPTED), **Ready** (PREPARING). Shows customer first name, items, total. No address.
- `/owner/reviews`: read-only list with average and count.

### Delivery (`delivery`, shared account) — `/delivery`
Two sections, no map:
- **Offers:** each card reads "**Acting as D3** · Restaurant X · 120 m away · N items · total" with a **countdown** from `expiresAt` and **Accept** / **Decline** buttons. Cards appear on `offer:new`, disappear on `offer:expired`, and also when the countdown ends.
- **Active deliveries:** per task: agent code, restaurant, status, address text and note (visible only after accepting), buttons **Picked up** (enabled only when the order is `READY`; otherwise show "Waiting for the restaurant") and **Delivered**.
- Loads from `GET /delivery/tasks` on mount and on every reconnect.

### Admin — `/admin` (tabs)
- **Restaurants:** table with status filter and name search; suspend/unsuspend.
- **Claims:** pending list (live via `claim:new`); **Approve** opens a modal showing the temporary password **once** with a *Copy* button and a warning that it will not be shown again; **Reject**.
- **Agents:** spawn N at lat/lng, clear free agents.
- **Orders:** all orders with status filter; **Reassign** for `NO_AGENT`.
- **Demo:** *Seed demo reviews*, *Clear demo reviews*.
- **Map:** admin map, free pan/zoom, restaurants as colored circle markers by status (grey UNCLAIMED, yellow PENDING_CLAIM, blue APPROVED, red ACTIVE, black SUSPENDED), agents as D/AD pins, plus the event log.

## 3. The LiveMap component (display-only)

**Props:** `center {lat, lng}`, `sideKm`, `restaurants`, `agents`, `mode` (`'user'` | `'tracking'`), `highlightRestaurantId?`, `accuracyMeters?`.

**Square and size**
- Container is **1:1** (`aspect-ratio: 1 / 1`), responsive, max width about 640 px.
- `box = boxFromCenter(center.lat, center.lng, sideKm)`.

**Leaflet configuration (exact intent)**
- `dragging: false`, `scrollWheelZoom: 'center'`, `touchZoom: 'center'`, `doubleClickZoom: 'center'`, `boxZoom: false`, `keyboard: false`, zoom control visible.
- After mount: compute `fitZoom` with `map.getBoundsZoom(box)`; set `minZoom = fitZoom`, `maxZoom = min(fitZoom + 2, 19)`; `maxBounds` = the box padded by 5%, `maxBoundsViscosity: 1`.
- **Always finish with `map.setView([center.lat, center.lng], zoom, { animate: false })`** using the same numbers as the U marker. This makes U sit at the exact center regardless of Mercator rounding. Repeat after any container resize (`ResizeObserver` → `invalidateSize()` → `setView`).
- Tiles from `VITE_OSM_TILE_URL` with the attribution `&copy; OpenStreetMap contributors` always visible.
- A dashed, non-interactive rectangle outlines the box.

**Pins** (all are `L.divIcon` round badges so the anchor is the badge center; none are clickable; hover shows a tooltip)
| Pin | Meaning | Look |
|---|---|---|
| **U** | The user / delivery point | 34 px, purple, soft pulse, `zIndexOffset` very high, `interactive: false`, `iconAnchor` at the center |
| **R** | Live restaurant | 28 px, red, tooltip = restaurant name |
| **D** | Agent `FREE` | 28 px, blue, tooltip = agent code |
| **D + ring** | Agent `OFFERED` | blue badge with an amber pulsing ring |
| **AD** | Agent `BUSY` | 32 px, green, letters "AD" |

- Keep one marker per id; on status change **swap the icon/class**, do not recreate. On position change (refresh) animate the move over about 600 ms.
- **Accuracy circle** centered on U (radius `accuracyMeters`, drawn radius capped at 1000 m, non-interactive). If accuracy > 500 m show a warning "Location is approximate".
- **Lines:** while an agent is `OFFERED`, draw a **dashed** line restaurant → agent; when `BUSY`, make it **solid**; remove on decline, timeout, cancel, or delivery.
- If `highlightRestaurantId` is set, that R pulses.
- **Legend** (HTML overlay): U, R, D, D with ring ("offer pending"), AD ("on delivery").
- **Mode `tracking`:** center = the order's saved `deliveryLocation`; show U, the order's restaurant R (highlighted), and its offered/assigned agent with the line. No refresh button.

**Event log panel** (next to or below the map; newest first; keep 20) built from `assignment:log` events and `recentLog`:
- `OFFERED` → "Offer D3 (120 m) → Restaurant X"
- `DECLINED` → "D3 declined"
- `TIMEOUT` → "D3 did not answer"
- `ACCEPTED` → "D3 accepted — assigned (#A1B2C3)"
- `NO_AGENT` → "No agent available for #A1B2C3"
- `CANCELLED` → "Order #A1B2C3 cancelled — D3 free"
- `DELIVERED` → "Delivered — D3 is free"

**Data flow**
1. When `center` is set: `GET /map?lat&lng`, emit `map:join`, render `restaurants`, `agents`, `recentLog`.
2. Apply socket events: `agent:status` and `agents:refreshed` (upsert by id), `agents:removed`, `restaurant:live` (add), `restaurant:hidden` (remove), `assignment:log` (prepend). **Ignore anything whose point is outside the box.**
3. On reconnect: refetch `GET /map` and re-emit `map:join`.
4. **Refresh agents** button (roles user/admin): `POST /map/refresh-agents` with the current center; disabled while in flight; the result arrives as `agents:refreshed`, which also updates everyone's map.
5. The map never accepts clicks that do anything.

## 4. Location flow (user dashboard)

1. On mount show a short explanation ("We use your location to show nearby restaurants and set your delivery point"), then call the Geolocation API (`enableHighAccuracy: true`, `timeout: 10000`, `maximumAge: 60000`).
2. **Success:** center = reading; call `PUT /me/address` `{lat, lng}` (only if the point moved at least `VITE_MIN_MOVE_METERS`, default 100 m, from the saved address, otherwise keep the old center and saved address so U never jitters). Render the map.
   After a successful GPS reading or manual place selection, call `POST /map/discover` with an empty body, including on small movements. Show progress separately from the live map. Skip demo centers.
3. **Update my location** button: re-read the position. If the move is under 100 m, keep the center and show "Location unchanged". If larger: save the address, recenter, refetch the map in one step.
4. **Denied / unavailable / timeout:** show a panel with three options: **Search a place** (text box + button; calls `POST /geo/search`; shows up to 5 results; choosing one becomes the center and is saved as the address), **Use demo location** (`GET /map/demo-center`), **Try again**. No type-ahead on search.
5. The shown address text and the editable note come from `GET /me/address`.
6. The same center feeds search (`/search` uses the saved address by default) and the order placement flow.

## 5. Live behavior to implement

- Owner orders page: `order:new` adds a card; `order:status` updates it.
- User order tracking: `order:status`, `order:partner-assigned`, `order:assignment-state`.
- Delivery console: `offer:new`, `offer:expired`, `task:removed`, plus countdown timers cleared on unmount.
- Admin: `claim:new`, `assignment:log`, `order:assignment-state`.
- On any socket reconnect refetch the screen's REST data.

## 6. Quality bar
- No inline magic numbers: put pin sizes, colors, and timings in one `mapConfig.js`.
- Unit tests (Vitest + React Testing Library): geo helpers, event-log text builder, countdown hook, pin-state-to-icon mapping, the "ignore events outside the box" filter, and the rule "moves under `MIN_MOVE_METERS` keep the center".
- A manual test checklist is included in `docs/PHASES.md` (Phase 10).
