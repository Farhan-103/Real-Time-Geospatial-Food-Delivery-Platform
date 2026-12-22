<!-- Phase 0 maps the supplied specifications to files, decisions and acceptance checks. -->
# Food Delivery implementation plan

The existing Project directory is the application root. Work locally, one phase per request. Phase 0 creates only this plan and the [decision record](ASSUMPTIONS.md). The machine reports Node.js v24.20.0 and npm 11.19.0, above the Node 20 minimum.

## Build sequence and evidence

| Phase | Deliverable | Checks before closing |
|---|---|---|
| 0 | Read AGENTS.md and all four root specs. Record layout, versions, tests, risks and choices. | Verify document coverage and local versions. No application code. |
| 1 | Server configuration, all schemas and indexes, health, HTTP middleware, authentication, permissions, socket rooms and seed scripts. | Start with temporary MongoDB. Check configuration failure, seed reruns, login, expired tokens, inactive users, role and password gates, rate limits, error envelopes and room isolation. |
| 2 | Geographic helpers, cached and queued Nominatim lookups, saved address and place search. | Measure box sides at 0 and 60 degrees within 1%, check edges and ring direction, invalid points, overwrite/delete, fallback, queue spacing, cache and throttling. |
| 3 | File and Overpass imports, public claims, admin decisions and owner creation. | Compare two imports, invalid entries and concurrent attempts. Test upstream failure, claim contention, email conflicts, rejection, rollback, forced password change and private notifications. |
| 4 | Owner profile, menu templates and editing, Go Live, visibility events, restaurant lists and suspension. | Check cross-owner denial, missing fields, available menu requirements, open and suspend transitions and room payloads. |
| 5 | Nearby search, weighted recommendations and query plans. | Verify filters, ordering, square boundaries, pagination and unrated scores. Record winning stages and documents examined for 1,000 or more synthetic restaurants. |
| 6 | Price and address snapshots, order lifecycle through READY, cancellation, role views, review totals and demo reviews. | Test tampered prices, availability, distance, quantities, competing transitions, auto-cancel, duplicate reviews, demo cleanup, privacy and order events. Acceptance starts a SEARCHING stub. |
| 7 | Agent pool, map snapshots, demo center, admin management, refresh and event history. | Check concurrent spawn, cap eviction, unique codes, overlap, FREE-only moves, throttling, permissions and geographic log filtering. Connect placement to ensureAgents. |
| 8 | Nearest-agent offers, retries, delivery actions, reassign, sweeper and restart recovery. | Exercise decline, timeout, exhausted rounds, parallel accepts, competing orders, cancellation, pickup prerequisites, delivery release, room events and inconsistent restart data. |
| 9 | React shell, auth state, guarded routes, HTTP and socket clients, shared UI and public pages. | Check role redirects, forced changes, session cleanup, reconnect, claims, API errors and client geometry. |
| 10 | Location flow, live and tracking maps, search, menu, cart, orders and ratings. | Test movement threshold, markers, log text, countdown and event filtering. Record all nine browser checks from PHASES.md including resize, denial and live assignment changes. |
| 11 | Owner pages, shared delivery console and admin tabs. | Test countdown, state buttons, role navigation and one-time modal. Walk through import to rating across separate tabs including a decline. |
| 12 | Review against section 9, finish README and Postman collection and verify configuration examples. | Run full lifecycle with two declines and a timeout. Run both packages' lint and tests. Document local setup, credits, shared login limitations and outstanding manual checks. |

## Planned file tree

Sibling filenames share a line. Braces expand to separate files with the indicated suffix. The root specs already exist. npm generates the lockfiles. The fixture comes from the owner. Local environment files and seed output stay ignored.

```text
Project/
  AGENTS.md  PROJECT_SPEC.md  API_AND_SOCKET_CONTRACT.md  FRONTEND_AND_MAP_SPEC.md  PHASES.md
  README.md
  docs/
    IMPLEMENTATION_PLAN.md  ASSUMPTIONS.md  postman_collection.json
  fixtures/
    overpass-sample.json
  server/
    package.json  package-lock.json  .env.example  .gitignore
    eslint.config.js  .prettierrc.json  .prettierignore  vitest.config.js
    scripts/
      {genSecret,seed,syncIndexes,importArea,explain}.js
    src/
      app.js  server.js
      config/  env.js  db.js
      models/
        {User,Restaurant,ClaimRequest,MenuItem,DeliveryAgent,Order}.js
        {AssignmentEvent,Review,AreaImport,GeoCache,Counter,pointSchema,index}.js
      routes/
        {auth,claims,restaurants,owner,orders,delivery,map,admin,geo,me,health}.js
      controllers/
        {auth,claims,restaurants,owner,orders,delivery,map,admin,geo,me}Controller.js
      validation/
        {auth,claims,restaurants,owner,orders,delivery,map,admin,geo,me,common}.js
      services/
        {auth,claim,import,nominatim,search,recommendation,order}Service.js
        {assignment,agent,review,map,restaurant,menu,seed}Service.js
        overpassClient.js  assignmentLog.js  orderViews.js
      middleware/
        {auth,requireRole,requireOwnership,mustChangePasswordGate,validate}.js
        {rateLimiters,sanitize,errorHandler,notFound}.js
      sockets/  index.js  rooms.js  realtime.js
      jobs/  timers.js  sweeper.js  recovery.js
      utils/  {geo,httpError,asyncHandler,logger,ids,passwords,lock}.js
      data/  menuTemplates.js
    tests/
      setup.js  database.js  factories.js  socketHelpers.js  httpMocks.js
      {env,models,health,auth,permissions,rateLimits,errors,sockets,seed}.test.js
      {geo,address,nominatim,overpass,imports,claims,owner,menu,visibility}.test.js
      {search,recommendations,orders,transitions,orderViews,reviews,sweeper}.test.js
      {agents,map,assignment,delivery,recovery,events,lifecycle}.test.js
  client/
    package.json  package-lock.json  .env.example  .gitignore  index.html
    eslint.config.js  .prettierrc.json  .prettierignore  vite.config.js
    src/
      App.jsx  main.jsx
      api/  {client,auth,claims,restaurants,orders,owner,delivery,map,admin,location}.js
      auth/  AuthProvider.jsx  RequireRole.jsx  session.js
      socket/  manager.js  SocketProvider.jsx
      map/
        {LiveMap,AdminMap,MapView,Markers,AgentLines,Legend,EventLog}.jsx
        {mapConfig,icons,eventText,mapState}.js
      pages/
        public/  {Login,Register,Claim}.jsx
        user/  {Dashboard,Search,Restaurant,Cart,MyOrders,OrderTracking}.jsx
        owner/  {ChangePassword,Profile,Menu,Orders,Reviews}.jsx
        delivery/  {Console,OfferCard,ActiveTask}.jsx
        admin/  {Admin,ImportArea,Restaurants,Claims,ApprovalModal,Agents,Orders,Demo,Map}.jsx
      components/
        {Layout,Navigation,Toast,PageState,Pagination,StatusBadge,Countdown}.jsx
        {LocationPanel,RestaurantCard,CartProvider,RatingForm,OrderStepper}.jsx
      hooks/  {useAuth,useSocketEvent,useGeolocation,useMapData,useCountdown,useCart}.js
      utils/  {geo,location,format,cart}.js
      styles/  {base,layout,forms,map,orders}.css
    tests/
      setup.js  {geo,api,eventText,icons,mapState,location,cart}.test.js
      {auth,guards,socket,countdownHook,countdown,approvalModal,navigation,orderButtons}.test.jsx
```

## Dependency targets

Proposed npm major ranges, not installed versions. Resolve compatible patch releases and verify peer requirements at each package's creation. Record exact resolutions in each package-lock.json. Use ES modules and plain CSS.

| Package scope | Version targets |
|---|---|
| Both development | eslint@9, prettier@3, vitest@4 |
| Server runtime | express@5, mongoose@8, socket.io@4, jsonwebtoken@9, bcryptjs@3, joi@18, helmet@8, cors@2.8.5, express-rate-limit@8, dotenv@17, morgan@1 |
| Server development | nodemon@3, supertest@7, mongodb-memory-server@10, socket.io-client@4 |
| Client runtime | react@18.3, react-dom@18.3, react-router@7, axios@1, leaflet@1.9, react-leaflet@4, socket.io-client@4 |
| Client development | vite@7, @vitejs/plugin-react@5, @testing-library/react@16, @testing-library/dom@10, jsdom@27, eslint-plugin-react@7, eslint-plugin-react-hooks@7 |

## Local execution and test isolation

- In each package, run `npm install` at creation and `npm ci` for repeatable installs afterward. Use `npm run dev` on server port 5000 and client port 5173. Include server scripts start, gen:secret, seed, import:area, explain and sync:indexes. Both packages get lint, format and test.
- Before database tests, provision a compatible cached mongod binary or select an installed local binary. Disable package postinstall downloads and runtime downloads during tests. Never fall back to the user's database. If provisioning or startup fails, run independent tests and report the database suites as unrun with the reason.
- Start MongoMemoryServer on loopback in Vitest setup. Inject its URI and an isolated database name before loading app configuration. Run database suites serially, await model index creation, clear documents between tests without dropping indexes and use parallel requests inside race tests. Use disposable seed files.
- Use Supertest for HTTP and socket.io-client against an ephemeral local port for room checks. Mock external HTTP and browser location. Use fake clocks for queue and timer units and short configurable real deadlines for integration tests. Close sockets, HTTP listeners, timers, Mongoose and mongod at teardown.
- End each implementation phase with `npm run lint` and `npm test` in every existing package. Run `npm run build` for the client. Report skipped checks separately from passes.

## Main risks and proposed decisions

- A cancellation can overlap an offer or review write. Filter updates by current state and ownership, compensate only matching writes and test restart recovery.
- A reconnect can miss a room event. Rejoin, load a fresh snapshot and merge buffered changes by id. Never poll order state.
- Geo indexes, coordinate order and map rounding can disagree. Use the specified conversions, real MongoDB query plans and browser checks at each zoom and resize.
- Location data and credentials can escape through diagnostics. Log only method, safe path, status and duration. Check role-specific response fields and keep test output free of private data.
- Network availability, missing fixture data and dependency compatibility can limit verification. Record each blocked check without claiming it passed.

The following register is copied from ASSUMPTIONS.md so the plan includes each question and its proposed answer.

| Phase | Question | Proposed choice |
|---|---|---|
| 0 | Where do we start, and which files are authoritative? | The project folder is the root. Start with Phase 0 because only instructions and specs exist. Read the four supplied specs at root and write new documents under docs. Leave the originals in place. |
| 0, 3 | Where is the real import sample? | fixtures/overpass-sample.json is absent. Use synthetic data for isolated tests and report the real fixture check as blocked until supplied. Never fetch a replacement in tests. |
| 1 | How can seed credentials be shown without logging passwords? | Preserve the no-password-output rule. Write newly generated credentials only to the ignored local file with restricted access. Print its path only. Preserve existing entries on ordinary reruns. This differs from the terminal display requested in section 11. |
| 1 | What configuration must exist before startup? | Require a Mongo URI and an identifying Nominatim agent with the placeholder replaced. Apply documented defaults. Generate a missing secret only outside production, once, without printing it. Tests inject isolated values and never modify the developer's environment file. |
| 1, 9 | What extra tooling is needed? | Use a Vite React plugin for JSX, jsdom for browser tests, Testing Library DOM for React Testing Library, and ESLint JSX plugins for component and hook checks. Use react-router v7 browser APIs. Use Node built-ins for HTTP clients, randomness and queues. |
| 1, 8 | Can forced-change or inactive users join socket rooms? | Deny socket access until active and the password gate is cleared. Check ownership before joining order rooms. Delivery access ends when its assigned task ends. Use temporary test routes for role checks until protected routes exist. |
| 2, 10 | Which coordinate ranges apply? | Validate finite world coordinates for stored points. Reject square centers beyond 85 degrees latitude and boxes crossing the antimeridian until split boxes are supported. Include edges. Mirror only browser-relevant math on the client. Keep GeoJSON on the server. |
| 2 | Does place search use reverse lookup fallback? | Only reverse lookup has a point for fallback. Return the contract's 502 for failed text searches. Apply the three-second address deadline across queue and network time. |
| 3 | What is updated on reimport? | Count existing matches as updated without mutating timestamps or owner fields. Count rejected and duplicate input rows as skipped. A file import uses the same filters and lock as HTTP. The lock covers one process only. Run the CLI separately from web imports. |
| 3 | How do claim approval and rejection races resolve? | Serialize decisions per claim in the single server, check pending states conditionally, and undo only changes owned by the failing operation. Restore the restaurant after failed submission. The rejection reason has no storage field, so validate it without persisting it. |
| 4 | Are restaurant details public? What makes a restaurant visible? | Follow the contract's user role and the specification's ACTIVE and open rule for customer detail, menu and reviews. Public claims expose only unclaimed names and ids. Require available menu items for profile completeness. |
| 4, 7 | What happens if suspension loses a previous status? How is latest activation known? | Follow the literal unsuspend rule, including APPROVED for ownerless restaurants. This prevents a previously unclaimed restaurant from being claimed again. Flag this for review. Propose a private activatedAt timestamp on transition to ACTIVE because updatedAt also changes on edits and reviews. |
| 4, 6 | Which routes have no explicit phase? | Include admin restaurant listing in Phase 4, owner and admin order lists and customer restaurant reviews in Phase 6. Put static paths before dynamic ids. |
| 5 | Which lists paginate? | Use meta for documented paginated routes. Preserve explicit caps and complete snapshot lists for maps, tasks, claims lookup, menus and recommendations. Break tied rankings by distance then id. |
| 6–8 | When does placement spawn agents? | Add ensureAgents to placement in Phase 7 when available. Keep acceptance at SEARCHING in Phase 6. Add real assignment and delivery transitions in Phase 8. Use conditional compensation for failures across documents. |
| 6, 8 | Which order data can each role receive? | Remove all address fields and coordinates, including restaurant coordinates, from owner orders. Restrict delivery to assigned active tasks with address text and note only after acceptance. Keep full delivery points for customer and admin. Send only status summaries to shared rooms. |
| 7 | Is the target agent count exact? | Treat it as a minimum subject to the global cap. Do not remove extra agents inside overlapping squares. Explicit admin spawn adds up to the requested count under the same lock and cap. Clear only FREE agents. |
| 8 | Can a late click select the next offer? | Check the observed agent, expiry and state atomically. The order-only action URL cannot identify a stale click arriving after reassignment. Propose echoing agentId and expiresAt from the displayed offer for both actions, pending agreement on that contract extension. |
| 8 | How do retries and recovery interact? | Count the first round in MAX_ASSIGN_RETRIES. Keep one timer per order, check the expected deadline on each callback, and recover SEARCHING orders with no retry date immediately. Release only agents still tied to the same order. |
| 9 | Which client defaults are missing? | Use http://localhost:5000/api for REST, http://localhost:5000 for sockets and ₹ as a configurable demo symbol. Use temporary role landing views until their pages exist. Delay socket connection until a forced password change succeeds. |
| 10 | How can a map draw a line or filter a log without restaurant ids or points? | Match orderId to the agent and use a unique in-box restaurant name from the log where possible. Never guess between duplicates. The last 20 entries may omit active links. Propose adding restaurantId and restaurantLocation to map events and a current link in snapshots before relying on exact reconstruction. |
| 10 | How does a tracking screen join updates safely? | Join authorized rooms before loading snapshots, buffer events during loading and merge by id. Rejoin and reload on reconnect. Use the saved order point for tracking. Keep U noninteractive and use hover-only labels on other pins. Exactly 100 m counts as a move. |
| 11 | How does delivery learn READY or another tab's acceptance? | Track each active order through order:track. Refetch tasks on TAKEN and reconnect. Never poll. Clear the one-time password when the approval modal closes. |
