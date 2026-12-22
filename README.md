<!-- Local setup and walkthrough for the Express API and React client. -->
# Food Delivery

Open [the four-role practice guide](docs/USER_GUIDE.html) in a browser for an interactive checklist covering setup, delivery, alternate outcomes and troubleshooting.

Run a local restaurant marketplace with four roles. Express and MongoDB store orders, Socket.io sends live updates, and React and Leaflet display nearby restaurants and simulated delivery agents.

## First run on Windows

Use Node.js 24 with npm and a separate demo database. Start local MongoDB or use your own Atlas connection. Run these commands from PowerShell. Skip installation for an already installed, running package.

```powershell
Set-Location "$HOME\Desktop\Project\server"
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Set `MONGO_URI` to your connection string (for local MongoDB, `mongodb://127.0.0.1:27017`). Check `MONGO_DB_NAME` before writing any data. Replace `YOUR_EMAIL_HERE` in `NOMINATIM_USER_AGENT` with your contact email. Leave a new `JWT_SECRET` blank for the generator. Save and close the file.

```powershell
npm run gen:secret
npm run sync:indexes
npm run seed
npm run dev
```

The seed script creates missing admin and delivery accounts. Read their credentials privately in `server/.seed-credentials.txt`. The terminal only reports the file location. Running seed again preserves existing passwords. Use `npm run seed -- --reset-passwords` only to deliberately replace both passwords.

In a second terminal start the client.

```powershell
Set-Location "$HOME\Desktop\Project\client"
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

Open [Sign in](http://localhost:5173/login). Use localhost consistently to match the configured origin. Check the API from another PowerShell window.

```powershell
Invoke-RestMethod 'http://localhost:5000/api/health'
```

## Discover nearby restaurants

Sign in or register as a customer first. On Home allow location access, or use Search a place → Search places and choose a result. Wait for **Area checked**. The server submits the surrounding 2 km × 2 km square to Overpass and creates unclaimed listings. Live discovery requires internet. Use a separate practice database and a public landmark for demos.

An empty customer map is expected until an owner goes live. In the admin tab open Restaurants, filter UNCLAIMED and choose a discovered name. The admin has no import action. Existing restaurants stay available during an outage. Retry with Update my location or select a place again. Use demo location needs an active restaurant and skips discovery.

## Walk through one delivery

Keep your customer tab open. Open independent new tabs at [Sign in](http://localhost:5173/login) for admin, owner and delivery. Type the URL in each new tab to keep the role sessions separate.

1. **Owner** — Choose **Claim your restaurant**, search for your discovered name with **Search restaurants**, select the result, complete the owner details using an unused email and click **Submit claim**.
2. **Admin** — Sign in with the seeded admin account. Open **Claims → Approve** on that claim. Use **Copy** before closing the one-time password dialog. Keep the password private.
3. **Owner** — Sign in with the claim email and temporary password. Complete **Set your password → Save password**. In **Profile** enter cuisines (for example `indian, cafe`), price for two and delivery time in minutes. Choose **Save profile → Menu → Add sample menu** or enter a dish name and price and choose **Add dish**. Ensure a dish is available. Return to **Profile → Go Live** and check for ACTIVE.
4. **Delivery** — Sign in with the seeded delivery account and keep **Delivery console** open. **One shared delivery login controls all simulated agents.** The signed-in User is separate from each DeliveryAgent. Check **Acting as** for the agent on each offer. Agent positions are simulated.
5. **Customer** — Return to Home at the same location. Look for the newly published restaurant and try **Refresh agents**.
6. **Customer** — Open **Search**, select the active restaurant, choose **Add to cart → View cart → Place order** and leave tracking open. The server calculates the total.
7. **Owner** — Open **Orders → Accept** within five minutes. **Delivery** — Choose **Decline** on the first two offers, leave the third unanswered for 60 seconds, then **Accept** the fourth. This needs four available agents nearby. If necessary use admin **Agents** to spawn agents and **Orders → Reassign** for NO_AGENT.
8. **Owner** — Choose **Preparing → Ready**. **Delivery** — Choose **Picked up → Delivered**. Watch the customer tab update through Socket.io.
9. **Customer** — Open **My orders → Rate this restaurant**, choose stars and click **Submit rating**. Check **Reviews** in the owner tab.

## Settings and privacy

The [server example](server/.env.example) and [client example](client/.env.example) list every setting and default. Restart each affected process after editing its local `.env`. Vite variables are public.

| Group | What to configure |
| --- | --- |
| Server and accounts | Keep port 5000, client origin http://localhost:5173 and development mode for this walkthrough. The server example includes database, JWT lifetime, bcrypt cost and both seed emails. |
| Maps | Keep `MAP_SIDE_KM` and `VITE_MAP_SIDE_KM` equal (2). Search defaults to 1,500 m and assignment to 3,000 m. The client also sets the API, socket and tile URLs, movement threshold and currency symbol. |
| External data | Overpass and Nominatim URLs, contact user agent, minimum geocoding interval and cache lifetime are server settings. |
| Demo behaviour | The server controls offer and restaurant deadlines, retries, sweep interval, agent counts, recommendation thresholds and request limits. Use one server process for in-memory timers and sockets. |

Only customers can self-register. The API checks roles and ownership, limits requests, hashes passwords and marks responses `no-store`. Access logs use method, route template, status and elapsed time. Keep local settings and seed credentials private.

**Home → Remove saved address** deletes the latest saved address. It pauses automatic location saving for that customer in that tab until a location is chosen again. Choose **Try again** to resume GPS. With an address saved, **Update my location** requests a fresh reading. Existing orders keep their delivery details. A separate active tab can save another location. Place searches and reverse geocoding can send location data to Nominatim. Map tile requests reveal the viewed area to the tile provider.

## REST requests

Import [the Postman collection](docs/postman_collection.json) into a local workspace. It contains 58 requests for `http://localhost:5000/api`. Start with health. Set `email` and `password` privately in a local, unsynced environment and send **Sign in**. Set `token` to the returned `data.token` for that role. Replace it when switching roles. Keep sensitive values out of exported collections, shared environments and logs.

Fill the IDs from prior responses, such as `restaurantId`, `menuItemId` and `orderId`. Use the current offer's `agentId` and `expiresAt` for delivery decisions. Send requests individually against demo data. Some requests cancel orders or clear data, and several actions are mutually exclusive. See the [API and socket contract](API_AND_SOCKET_CONTRACT.md) for payloads and events.

## Checks and scripts

Install both packages before testing. Tests use a temporary real MongoDB process with mocked Overpass and Nominatim. Runtime downloads are disabled. Have a cached mongodb-memory-server binary or set `MONGOMS_SYSTEM_BINARY` to the installed mongod executable. A separate import test runs only when `fixtures/overpass-sample.json` is present at the project root. The synthetic tests run without that file.

```powershell
Set-Location "$HOME\Desktop\Project\server"
npm run lint
npm test
npm run explain
Set-Location ..\client
npm run lint
npm test
npm run build
```

- Both packages support `npm run dev` for development and `npm run format` to rewrite formatting. Lint runs ESLint and tests run Vitest.
- Server `npm start` runs without file watching. `gen:secret` fills a missing signing key, `sync:indexes` creates required indexes, `seed` prepares the demo accounts. `explain` checks search and recommendation query plans on a temporary synthetic dataset.
- Client `npm run build` produces the compiled files in `client/dist`.
- For the separate browser check, stop the client with Ctrl+C to free port 5173. From `client` run `node tests/browserServer.js` and open [the browser test](http://localhost:5173/tests/browser.html) in a new tab. It uses a temporary database, simulated location denial and blank tiles. The test server closes after the run.

## Sources and credits

Map data and tiles © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Restaurant names and positions come from OpenStreetMap through [Overpass](https://overpass-api.de/). Place lookup and reverse geocoding use [Nominatim](https://nominatim.openstreetmap.org/). Leaflet renders the map. Respect the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/) and [geocoding policy](https://operations.osmfoundation.org/policies/nominatim/). Sample menus, seeded reviews and delivery agents are generated for this demo. An imported restaurant starts unclaimed.

See [project assumptions](docs/ASSUMPTIONS.md) for decisions made during implementation.
