# AirWise AI

A GenAI clean-air assistant for families and communities in Indian cities during winter smog. It shows the air you're breathing, plans your day around cleaner hours, guides indoor air, compares travel options, and explains the impact of each choice in kg CO₂e and rupees, with the method shown.

Cities: any city or town in India, found through the Open-Meteo Geocoding API (GeoNames data). Delhi NCR, Mumbai, Bengaluru and Lucknow are featured as pilot cities. Languages: English and Hindi.

## Run it

Requires Node 24+.

```bash
npm install
cp .env.example .env        # add GEMINI_API_KEY to turn on Gemini answers
npm run dev                 # API on :8787, app on http://localhost:5173
```

Without `GEMINI_API_KEY`, the assistant answers from its verified rules. Everything else works the same.

To make yourself an administrator, set `ADMIN_EMAIL` in `.env`, then register with that email.

Production build: `npm run build && npm start` serves the app and API from one Node process on `PORT`.

| Command | What it does |
|---|---|
| `npm test` | Unit and API tests (Vitest, offline, in-memory database) |
| `npm run test:e2e` | Browser flows and axe accessibility checks in light and dark mode (Playwright; uses local Chrome) |
| `npm run typecheck` | Strict TypeScript across server, web and tests |
| `npm run lint` | ESLint |

## How it works

```
Browser (Preact, 39 KB gzipped JS)
   │  JSON over /api/v1  (session cookie, same-origin)
   ▼
Hono API on Node ── SQLite (node:sqlite, no extra server)
   │
   ├─ Environment service ── Open-Meteo air quality + weather (cached 15 min)
   │     └─ CPCB AQI calculator (deterministic)
   ├─ Orchestrator
   │     ├─ intent router → only the agents that intent needs
   │     ├─ specialists: environmental, forecast, exposure, lifestyle,
   │     │               indoor, mobility, sustainability, impact, community
   │     ├─ Gemini writes the answer from their evidence (JSON schema output)
   │     └─ safety validator → rejects unsafe claims or invented readings
   ├─ Planner, impact calculator, route comparison (OpenStreetMap)
   └─ Accounts, households, sensors, notifications, community, admin
```

The specialist agents are plain functions that return structured evidence. The language model never produces facts; it only phrases what the agents found. If a draft claims something is "safe", gives medical direction, or quotes an AQI or concentration not in the evidence, the validator replaces it with the rules-based answer and says so.

## Evaluation areas

**Problem statement alignment**
- Low-emission daily routines: the *My day* timeline uses forecast hours for school runs, ventilation, outdoor time, errands and cooking.
- Indoor air quality hacks: the *Home air* screen covers ventilation, a DIY box-fan filter for low budgets, cooking smoke, carbon-monoxide safety and damp.
- Sustainable alternatives: travel comparison, carpooling, pressure cooking, saving electricity, no burning.
- Tailored to location and lifestyle: city, household make-up, commute, budget, fuel and heating.
- Clear impact: every estimate shows its inputs, factors and sources, method version and uncertainty.

**Security**
- Passwords are hashed with scrypt. Session tokens, invite codes and sensor tokens are stored only as SHA-256 hashes.
- Session cookies are HttpOnly and SameSite.
- Cross-site requests are blocked by requiring JSON plus an Origin check.
- Requests have a strict CSP and security headers, zod validation on every input, body size limits and per-route rate limits.
- Roles and household boundaries are enforced on the server. Errors never expose internal details.
- Prompt-injection text is passed to Gemini as data, never as instructions, and model output is validated before display. The Gemini key stays on the server.
- Privacy: no conversation storage, data export and account deletion, and community pages never show who filed a report.

**Efficiency**
- One Node process and SQLite, with no Redis or Postgres needed.
- Environment data is cached per city, with duplicate in-flight requests merged.
- Gemini is called once per question, without thinking tokens; the AQI and impact maths run in plain code.
- The frontend is 39 KB JS + 5 KB CSS gzipped.

**Testing**
- 82 unit and API tests cover:
  - CPCB breakpoints and missing data
  - stale data and provider failure
  - safety rules and invented readings
  - agent routing
  - planner timing
  - impact reproducibility
  - auth, roles, CSRF and rate limits
  - households, sensors, notifications and community moderation
- 20 browser tests include axe checks on every screen in both colour schemes.

**Accessibility**
- Targets WCAG 2.2 AA.
- Semantic landmarks and headings, a skip link, and focus moved to the new page's heading on navigation.
- Visible focus rings and 44px touch targets.
- Colour is never the only signal; every AQI colour has a text label.
- The forecast scrubber is a native range input with spoken values.
- Reduced-motion preferences stop all ambient animation.
- Full Hindi interface.

**Code quality**
- Strict TypeScript, and types are shared between server and web.
- Small modules: agents, libraries, routes and screens.
- Pure functions for the maths.
- Dependency injection (data provider, LLM, fetch) so tests run offline.

## Data honesty

- Air quality comes from Open-Meteo's CAMS model output. These are city-scale model estimates (about 40 km cells), not station readings, and the app says so.
- Missing pollutants show as unavailable, never zero.
- Data older than 3 hours is marked out of date.
- Forecasts are visually distinct from past hours.
- CPCB leaves the "Severe" band open-ended; the upper bounds used to close it are listed in `server/lib/aqi.ts`.
- Impact is an estimate of greenhouse gases and money. The app never claims it changes local AQI.
- City search uses the Open-Meteo Geocoding API. Results are limited to populated places in India; small villages are hidden when a town of 10,000+ or a district seat matches. A city is saved to the database the first time someone uses it, and saved cities stay searchable if the API is down.
- Routes come from OpenStreetMap services (Nominatim, FOSSGIS OSRM). There's no live traffic, and bus and metro times are estimates.

Open-Meteo (air quality and geocoding) and the OpenStreetMap services are free for non-commercial use. Check their terms, or switch providers through `EnvironmentProvider`, before any commercial launch.

## Indoor sensors

1. Register a sensor on *Home air* to get a one-time token.
2. Devices post readings with that token:

```bash
curl -X POST http://localhost:8787/api/v1/indoor/sensor-readings \
  -H "Authorization: Bearer aws_…" -H "Content-Type: application/json" \
  -d '{"pm25": 42, "co2": 850, "humidity": 55}'
```
