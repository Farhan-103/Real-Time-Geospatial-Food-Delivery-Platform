# API and Socket Contract

Base path `/api`. JSON only. Ids are strings. Dates are ISO 8601 UTC. **Locations in API payloads are `{ lat, lng }`** (never GeoJSON); convert at the boundary with the geo helpers. Money values are numbers with at most 2 decimals.

## 1. Conventions

**Auth header:** `Authorization: Bearer <jwt>`. Routes marked *public* need none.

**Success:** `{ "data": <payload>, "meta"?: { "page", "limit", "total" } }`. Lists are paginated with `page` (≥ 1) and `limit` (1–50, default 10).

**Error:** `{ "error": { "code": "STRING", "message": "human readable", "details"?: [...] } }`

| HTTP | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Input failed validation (`details` lists fields) |
| 400 | `LOCATION_REQUIRED` | Search/map needs a location and none given or saved |
| 400 | `ADDRESS_REQUIRED` | Placing an order without a saved address |
| 400 | `RESTAURANT_OUT_OF_RANGE` | Restaurant outside the 2×2 km square around the delivery location |
| 400 | `PROFILE_INCOMPLETE` | Go Live requirements not met |
| 401 | `UNAUTHENTICATED` | Missing/invalid/expired token, inactive user |
| 401 | `INVALID_CREDENTIALS` | Login failed (generic message) |
| 403 | `FORBIDDEN` | Wrong role or not the owner |
| 403 | `PASSWORD_CHANGE_REQUIRED` | `mustChangePassword` is true |
| 404 | `NOT_FOUND`, `NO_ACTIVE_RESTAURANTS` | |
| 409 | `EMAIL_IN_USE`, `RESTAURANT_NOT_CLAIMABLE`, `INVALID_TRANSITION`, `OFFER_EXPIRED`, `ALREADY_REVIEWED`, `RESTAURANT_NOT_AVAILABLE` | |
| 429 | `RATE_LIMITED` | |
| 502 | `EXTERNAL_SERVICE_ERROR` | Overpass failed or timed out (customer discovery) |
| 500 | `INTERNAL` | Unexpected; never leak stack traces |

## 2. Shared shapes

```
User        { id, name, email, role, mustChangePassword }
Point       { lat, lng }
Address     { location: Point, text, note, updatedAt }

RestaurantSummary { id, name, cuisines[], rating, ratingCount, priceForTwo, avgDeliveryTime,
                    isOpen, location: Point, description?, distanceMeters? }
RestaurantDetail  RestaurantSummary + { status, osmCuisine? }   (status only for owner/admin)
MenuItem    { id, name, description, price, category, isVeg, isAvailable }

Order {
  id, shortId, status, items: [{ menuItemId, name, price, qty }], totalAmount,
  addressText, addressNote, deliveryLocation: Point,         // owner view omits these 3
  restaurant: { id, name, location: Point },
  customerName?,                                              // first name, owner/admin view
  assignment: { state, assignedAgent: { id, code } | null, offerExpiresAt? },
  statusHistory: [{ status, at, by }], cancelReason?, myRating?, createdAt
}

Agent       { id, code, location: Point, status, orderId | null }
AssignmentEvent { id, type, orderId, orderShortId, agentCode, restaurantName,
                  distanceMeters?, at }

Offer (delivery console) { orderId, shortId, agentId, agentCode, restaurant: { id, name },
                           distanceMeters, itemsCount, totalAmount, expiresAt }
ActiveTask (delivery console) { orderId, shortId, agentId, agentCode, restaurantName,
                                status, addressText, addressNote }   // address visible only after accept
```
`deliveryLocation` appears only in the customer's and admin's order views. The delivery console never receives coordinates of the customer.

## 3. Endpoints

### Health and auth
| Method | Path | Access | Request | Success | Errors |
|---|---|---|---|---|---|
| GET | `/health` | public | | `{status:"ok", time}` | |
| POST | `/auth/register` | public | `{name, email, password}` | 201 `{token, user}` (role `user`) | 400, 409 `EMAIL_IN_USE` |
| POST | `/auth/login` | public (rate-limited) | `{email, password}` | `{token, user}` | 401 `INVALID_CREDENTIALS`, 429 |
| GET | `/auth/me` | any | | `{user}` | 401 |
| POST | `/auth/change-password` | any | `{currentPassword, newPassword}` | `{ok:true}` and clears `mustChangePassword` | 400, 401 |

### Claims (public)
| Method | Path | Request | Success | Errors |
|---|---|---|---|---|
| GET | `/claims/restaurants?q=` | | `[ {id, name} ]` (≤ 50, UNCLAIMED only) | 429 |
| POST | `/claims` | `{restaurantId, ownerName, ownerEmail, phone, note?}` | 201 `{claimId, status:"PENDING"}` | 400, 409 `RESTAURANT_NOT_CLAIMABLE` / `EMAIL_IN_USE`, 429 |

### Me and geo (role `user`)
| Method | Path | Request | Success |
|---|---|---|---|
| PUT | `/me/address` | `{lat, lng, note?}` | `{address}` (reverse-geocoded text or fallback; latest only) |
| GET | `/me/address` | | `{address}` or `null` |
| DELETE | `/me/address` | | 204 |
| POST | `/geo/search` | `{q}` (button press only) | `[ {label, lat, lng} ]` (≤ 5). 502 `EXTERNAL_SERVICE_ERROR` on failure, 429 |

### Restaurants (role `user`)
| Method | Path | Request | Success |
|---|---|---|---|
| GET | `/restaurants` | query: `lat?, lng?, cuisine?, minRating?, maxPrice?, maxTime?, q?, sort?, page?, limit?` | `[RestaurantSummary]` with `distanceMeters` + `meta` |
| GET | `/restaurants/recommended` | query: `lat?, lng?` | up to 10 `RestaurantSummary` ordered by weighted score |
| GET | `/restaurants/:id` | | `RestaurantDetail` (users: only ACTIVE) |
| GET | `/restaurants/:id/menu` | | `[MenuItem]` (available only) |
| GET | `/restaurants/:id/reviews` | `page, limit` | `[ {id, rating, comment, authorName, createdAt} ]` + `meta` (`authorName` = first name, or "Guest" for demo) |

### Orders (role `user`)
| Method | Path | Request | Success | Errors |
|---|---|---|---|---|
| POST | `/orders` | `{restaurantId, items:[{menuItemId, qty}], addressNote?}` | 201 `Order` | 400 `ADDRESS_REQUIRED`/`RESTAURANT_OUT_OF_RANGE`/validation, 409 `RESTAURANT_NOT_AVAILABLE` |
| GET | `/orders/my` | `page, limit` | `[Order]` with `myRating` | |
| GET | `/orders/:id` | | `Order` (customer, owner of the restaurant, admin, or delivery console for active tasks) | 403, 404 |
| POST | `/orders/:id/cancel` | | `Order` (only PLACED/ACCEPTED) | 409 `INVALID_TRANSITION` |
| POST | `/orders/:id/review` | `{rating:1-5, comment?}` | 201 `{review, restaurant:{rating, ratingCount}}` | 409 `ALREADY_REVIEWED`/`INVALID_TRANSITION` (not delivered) |

### Owner (role `restaurant`, own restaurant only)
| Method | Path | Request | Success |
|---|---|---|---|
| GET | `/owner/restaurant` | | `RestaurantDetail` with `status`, `osmCuisine` |
| PATCH | `/owner/restaurant` | `{description?, cuisines?, priceForTwo?, avgDeliveryTime?}` | `RestaurantDetail` |
| PATCH | `/owner/restaurant/open` | `{isOpen}` | `RestaurantDetail` (ACTIVE only; emits live/hidden) |
| POST | `/owner/restaurant/go-live` | | `RestaurantDetail` (400 `PROFILE_INCOMPLETE` with details) |
| GET | `/owner/menu` | | `[MenuItem]` (all) |
| POST | `/owner/menu` | `{name, description?, price, category?, isVeg?, isAvailable?}` | 201 `MenuItem` |
| PATCH | `/owner/menu/:itemId` | partial fields | `MenuItem` |
| DELETE | `/owner/menu/:itemId` | | 204 |
| POST | `/owner/menu/sample` | `{template?}` | `[MenuItem]` created from the template matching the cuisine |
| GET | `/owner/orders` | `status?, page, limit` | `[Order]` (owner view) |
| POST | `/owner/orders/:id/accept` | | `Order` (starts assignment) |
| POST | `/owner/orders/:id/reject` | `{reason?}` | `Order` |
| POST | `/owner/orders/:id/preparing` | | `Order` |
| POST | `/owner/orders/:id/ready` | | `Order` |
| GET | `/owner/reviews` | `page, limit` | `[review]` + `meta` (read-only) |

All owner order actions return `409 INVALID_TRANSITION` if the current status is not the expected one.

### Delivery console (role `delivery`, the shared account)
| Method | Path | Request | Success | Errors |
|---|---|---|---|---|
| GET | `/delivery/tasks` | | `{ offers: [Offer], active: [ActiveTask] }` | |
| POST | `/delivery/offers/:orderId/accept` | | `{ task: ActiveTask }` | 409 `OFFER_EXPIRED` |
| POST | `/delivery/offers/:orderId/decline` | | `{ ok: true }` | 409 `OFFER_EXPIRED` |
| POST | `/delivery/orders/:orderId/pickup` | | `{ status: "PICKED_UP" }` | 409 `INVALID_TRANSITION` (not READY or not assigned) |
| POST | `/delivery/orders/:orderId/deliver` | | `{ status: "DELIVERED" }` | 409 `INVALID_TRANSITION` |

### Map (roles `user`, `admin`, except customer-only discovery)
| Method | Path | Request | Success |
|---|---|---|---|
| POST | `/map/discover` | Customer only, empty body. Uses saved address. | 204 after discovery or cache hit, 400 without address, 502 upstream failure, 503 busy. |
| GET | `/map` | query `lat, lng` (required) | `{ center: Point, sideKm, box: {south,west,north,east}, restaurants: [{id,name,location,cuisines,rating}], agents: [Agent], recentLog: [AssignmentEvent] }` (also runs `ensureAgents`) |
| POST | `/map/refresh-agents` | `{lat, lng}` | `{ agents: [Agent] }` (changed FREE agents only) |
| GET | `/map/demo-center` | | `Point` or 404 `NO_ACTIVE_RESTAURANTS` |

### Admin (role `admin`)
| Method | Path | Request | Success |
|---|---|---|---|
| GET | `/admin/restaurants` | `status?, q?, page, limit` | `[RestaurantDetail]` + `meta` |
| POST | `/admin/restaurants/:id/suspend` | | `RestaurantDetail` |
| POST | `/admin/restaurants/:id/unsuspend` | | `RestaurantDetail` |
| GET | `/admin/claims` | `status?, page, limit` | `[ {id, restaurant:{id,name}, ownerName, ownerEmail, phone, note, status, createdAt} ]` + `meta` |
| POST | `/admin/claims/:id/approve` | | `{ claim, owner:{id,email}, tempPassword }` (**shown once**) |
| POST | `/admin/claims/:id/reject` | `{reason?}` | `{ claim }` |
| POST | `/admin/agents/spawn` | `{lat, lng, count?}` | `{ agents: [Agent] }` |
| DELETE | `/admin/agents` | | `{ deleted }` (FREE agents only) |
| GET | `/admin/orders` | `status?, page, limit` | `[Order]` (full view) + `meta` |
| POST | `/admin/orders/:id/reassign` | | `Order` (re-runs assignment when `NO_AGENT`) |
| POST | `/admin/demo/seed-reviews` | | `{ created }` |
| DELETE | `/admin/demo/reviews` | | `{ deleted }` |
| GET | `/admin/map` | | `{ restaurants: [{id,name,location,status,isOpen}], agents: [Agent] }` |

## 4. Socket.io contract

**Connect:** client sends `auth: { token }`. The server verifies the JWT and loads the user **before** accepting the connection; invalid → connection error `UNAUTHENTICATED`. CORS origin = `CLIENT_ORIGIN`.

**Rooms the server joins automatically on connect**
| Room | Who |
|---|---|
| `user:<userId>` | everyone |
| `restaurant:<restaurantId>` | `restaurant` role, if they own a restaurant |
| `delivery` | `delivery` role |
| `admin` | `admin` role |

**Client → server events** (all use an ack callback `{ ok: true }` or `{ ok: false, error: "CODE" }`)
| Event | Payload | Rule |
|---|---|---|
| `map:join` | `{}` | `user`/`admin` only; joins room `map` |
| `map:leave` | `{}` | leaves `map` |
| `order:track` | `{ orderId }` | allowed for the order's customer, the restaurant's owner, an admin, or the delivery role for an active task; joins room `order:<orderId>`. Otherwise `{ok:false, error:"FORBIDDEN"}` |
| `order:untrack` | `{ orderId }` | leaves the room |

**Server → client events** (emitted only **after** the database change succeeded)
| Event | Room(s) | Payload |
|---|---|---|
| `order:new` | `restaurant:<id>` | `{ order }` (owner view) |
| `order:status` | `order:<id>`, `user:<customerId>`, `restaurant:<id>` | `{ orderId, status, at }` |
| `order:partner-assigned` | `order:<id>`, `user:<customerId>` | `{ orderId, agent: { id, code } }` |
| `order:assignment-state` | `order:<id>`, `user:<customerId>`, `admin` | `{ orderId, state }` (`SEARCHING`, `NO_AGENT`) |
| `offer:new` | `delivery` | `{ offer: Offer }` |
| `offer:expired` | `delivery` | `{ orderId, agentId, reason }` (`DECLINED`, `TIMEOUT`, `CANCELLED`, `TAKEN`) |
| `task:removed` | `delivery` | `{ orderId }` (order cancelled while active) |
| `agent:status` | `map`, `admin` | `{ agent: Agent }` |
| `agents:refreshed` | `map`, `admin` | `{ agents: [Agent] }` (clients **upsert by id**; also used for newly spawned agents) |
| `agents:removed` | `map`, `admin` | `{ ids: [agentId] }` |
| `assignment:log` | `map`, `admin` | `{ event: AssignmentEvent }` |
| `restaurant:live` | `map`, `admin` | `{ restaurant: { id, name, location, cuisines, rating, status } }` |
| `restaurant:hidden` | `map`, `admin` | `{ restaurantId }` |
| `claim:new` | `admin` | `{ claimId, restaurantName }` |

**Client rules:** keep one socket per logged-in session. On every `connect` (including automatic reconnects) re-emit `map:join` / `order:track` for what the current screen needs and **refetch current data by REST**. Rooms do not survive reconnects. The client ignores map events for points outside its own square.
