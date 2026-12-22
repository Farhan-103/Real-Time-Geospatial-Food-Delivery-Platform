# AGENTS.md — Rules for the coding agent

You are building the **Food Delivery** project (Node/Express/MongoDB/Socket.io server + React/Leaflet client) end to end, on the user's local machine only. Read this file at the start of every task.

## Source of truth (read in this order)
1. `docs/PROJECT_SPEC.md` — what to build and the rules
2. `docs/API_AND_SOCKET_CONTRACT.md` — every endpoint and socket event
3. `docs/FRONTEND_AND_MAP_SPEC.md` — client pages and the live map
4. `docs/PHASES.md` — the phases, in order, with acceptance criteria

You have no memory of earlier conversations. These files are everything you know about the project. Do not contradict them. Do not rename env variables, endpoints, socket events, statuses, error codes, or collections.

## Working method
1. Do exactly ONE phase per request: the one the user names. Do not start the next phase.
2. Before coding, write a short plan (files to add or change, risks). Then implement.
3. Write tests as you go. At the end of the phase run lint and the full test suite, and fix failures.
4. If the spec is unclear or two rules conflict, pick the safest option, record it in `docs/ASSUMPTIONS.md` (phase, question, choice), and continue. Stop to ask only if the task is impossible.
5. Stay inside the phase scope. Fix an earlier-phase problem only if it blocks you, and say so in the report.
6. End every phase with this report:
   - **Done:** what now works
   - **Files added/changed**
   - **Commands run and results** (lint, tests)
   - **Could not run / not verified** (and why)
   - **Assumptions recorded**
   - **Known issues**
   - **How to try it manually** (exact commands and example requests)

## Hard rules
- **No git operations at all**: no init, add, commit, push, branch, remote. (A `.gitignore` file is fine to create.)
- **No deployment work**: no Dockerfile, CI config, hosting config, cloud commands.
- **Never hard-code secrets.** Secrets live only in `.env` files. Commit-safe placeholders live in `.env.example`. Never print secrets, tokens, or passwords in logs. Never ask the user for secrets in chat.
- **Never log coordinates** (lat/lng), `Authorization` headers, passwords, temp passwords, or tokens.
- **Never trust the client**: recompute prices on the server, validate every location and every input, check role AND ownership on every protected route.
- **No polling** for order or assignment state. Use Socket.io events. REST is for actions and initial loads.
- **No multi-document transactions.** Use single-document atomic conditional updates (see spec).
- **No scraping** other websites. No copying real menus. Menus are generated demo templates.
- **Tests never call external services.** Mock Overpass and Nominatim HTTP.
- Use **JavaScript, ES modules, npm**. Follow ESLint + Prettier. Small files, clear names, short comments where logic is not obvious.
- Use only the libraries listed in the spec unless a phase clearly needs another; record any addition in `docs/ASSUMPTIONS.md`.

## Code comments (required, in every phase)
The owner of this project is a student who must be able to read and understand every file. Write comments in **simple, plain English**.
- **Every function, class, route handler, middleware, service, model, hook, and React component** gets a short `//` comment directly above it: what it does, what goes in, what comes out (1–3 lines).
- Put a short **`//` comment beside or above tricky lines** and explain *why*, not just what: geo math, `[lng, lat]` vs `[lat, lng]`, atomic conditional updates and locks, aggregation stages, socket rooms and events, timers, JWT and role/ownership checks.
- Put a **file header comment** at the top of every file: what the file is for and how it connects to the other files.
- Do not comment obvious lines (for example a plain variable assignment). No long essays. Keep comments correct when code changes.
- Use `//` in JavaScript. In JSX markup use `{/* ... */}`. In CSS use `/* ... */`. JSON files get no comments.
- Never put secrets or real credentials in comments.

## Environment limits (assume the worst)
- You may have **no internet** and **no MongoDB**. Tests use `mongodb-memory-server` (real mongod, needed for geo queries). If its binary cannot be downloaded or started, write the tests anyway, say plainly that they were **not run**, and why.
- The user supplies `MONGO_URI` and the Nominatim contact email in their local `.env`. You never need them to build or test.
- Dates are ISO 8601 UTC strings. Ids are strings (ObjectId hex) in all API responses.

## Fixed names (do not change)
- Env variables: see `docs/PROJECT_SPEC.md` section 10.
- Statuses: Restaurant `UNCLAIMED, PENDING_CLAIM, APPROVED, ACTIVE, SUSPENDED`. Order `PLACED, ACCEPTED, PREPARING, READY, PICKED_UP, DELIVERED, REJECTED, CANCELLED`. Agent `FREE, OFFERED, BUSY`. Claim `PENDING, APPROVED, REJECTED`. Assignment state `IDLE, SEARCHING, OFFERED, ASSIGNED, NO_AGENT`.
- Roles: `user, restaurant, delivery, admin`.
- Ports: server `5000`, client `5173`.
