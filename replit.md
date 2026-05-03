# Sprout — AI Plant Care App

## Overview

pnpm workspace monorepo using TypeScript. Sprout is a full-stack AI-powered plant care web app with a mobile-first design (max 480px).

## Architecture

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5 (api-server)
- **Database**: PostgreSQL + Drizzle ORM (lib/db)
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec in lib/api-spec)
- **Auth**: Clerk (`@clerk/react` v5, managed by Replit)
- **AI**: Anthropic Claude (via Replit AI Integration)
- **Frontend**: React + Vite + Tailwind v4 (artifacts/sprout)
- **Sun intelligence**: suncalc (+ @types/suncalc) — `artifacts/sprout/src/lib/sunCalc.ts`

## Artifacts

- `artifacts/api-server` — Express API server, port from `$PORT`, path `/api`
- `artifacts/sprout` — React mobile-first frontend, Wouter routing, basePath from `$BASE_URL`

## Shared Libraries

- `lib/api-spec` — OpenAPI spec + Orval codegen config
- `lib/api-client-react` — Generated React Query hooks + Zod schemas
- `lib/db` — Drizzle ORM schema + migrations (tables: users, plants, tasks, streaks, waitlist, schedule_qa_log, garden_zones, plant_positions, zone_assignments, shopping_checks)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)

## Clerk Auth

- Package: `@clerk/react` (not `@clerk/clerk-react`)
- `@clerk/themes` for sign-in/sign-up appearance
- `publishableKeyFromHost` from `@clerk/react/internal` resolves key from hostname
- `VITE_CLERK_PROXY_URL` is empty in dev, auto-set in prod by Replit
- Clerk env vars: `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`

## Design System (updated)

### Colors

| Token | Hex | Usage |
|-------|-----|-------|
| `cream` | `#f4ede0` | App background |
| `parchment` | `#faf6ef` | Card background |
| `forest` | `#1a3a2a` | Primary text, dark UI |
| `sage` | `#7a9e7e` | Muted text, secondary |
| `sage-light` | `#e4ede5` | Light accents, info pills |
| `terracotta` | `#c0572a` | CTAs, primary actions |
| `border-color` | `#e8e4de` | Dividers |

### Fonts

- **Cormorant Garamond** (serif, `font-serif`) — headings, large numbers
- **DM Sans** (sans, `font-sans`) — body, labels, UI text

## App Screens

- `/sign-in`, `/sign-up` — Clerk auth with branded appearance
- `/onboarding` — 3-step: welcome, location/climate, preferences
- `/home` — Rebuilt: day label, AI weekly summary, climate pill, sun strip (4 items), seasonal card, garden snapshot (3 plants + urgency dots), today's tasks (max 3, compact collapsed/expandable cards, "See this week's plan →" link), week bar strip
- `/garden` — Plant grid with tabs: Plants (grid + filters), Map (links to /garden/map), Calendar (This week / Month sub-tabs; URL param `?tab=Calendar` auto-selects), Shop
- `/garden/map` — Garden map with zones + drag-to-place plant dots + zone sun summary card + live sun arrow overlay on sketch canvas
- `/shopping` — AI-generated shopping list sorted by urgency
- `/add-plant` — 3-step: name, photo/tag (20+ fields extracted), details
- `/plant/:plantId` — Plant profile: hero photo, info pills (sage-light/sage), season watering cards (2×2 grid), sun match context, collapsible seasonal tasks/feeding/pruning
- `/discover` (Memory tab) — "Your garden's story": On This Day, Growing Season progress bar, Coming Up tasks, Daylight Chart
- `/settings` — User profile, stats (plants / days growing / growing days), no streak, no Dev Testing section

## Sun Intelligence (`artifacts/sprout/src/lib/sunCalc.ts`)

Functions:
- `getDailyData(lat, lon)` → sunrise, sunset, day length
- `getCurrentSunPosition(lat, lon)` → azimuth, elevation, direction, intensity
- `getSeasonalSunData(lat, lon, facing)` → per-season sun hours and category (full_sun/partial_sun/full_shade)
- `getLiveSunArrow(lat, lon)` → live sun arrow data (rotation_deg, direction_short, intensity) — used in garden map canvas overlay
- `getMonthlyDayLengths(lat, lon)` → 12-month daylight hours array — used in Memory tab chart
- `assessSunMatch(plantSunNeeds, zoneSunCategory)` → match assessment (good/warning icon + label)

## AI Routes

- `GET /api/ai/home-summary` — weekly-cached AI-generated home summary per user
- `POST /api/ai/climate` — generate climate profile
- `POST /api/ai/extract-tag` — extract plant info from photo

## API Routes

All prefixed `/api/`:
- `/users/me` — GET, PATCH user profile
- `/plants` — GET list, POST create (5-plant free limit, 20+ fields)
- `/plants/:id` — GET, PATCH, DELETE
- `/plants/:id/schedule` — POST generate validated AI schedule (three-tier + QA)
- `/tasks` — GET list (with `date`, `dateFrom`, `dateTo`, `plantId`, `completed`, `limit` query params)
- `/tasks/:id/complete`, `/tasks/:id/snooze` — POST
- `/ai/climate` — POST generate climate profile
- `/ai/extract-tag` — POST extract plant info from photo
- `/ai/home-summary` — GET weekly AI home summary
- `/upload/image` — POST upload plant photo
- `/dashboard/summary` — GET stats and weekly activity
- `/shopping` — GET consolidated shopping list; PATCH /shopping/check to check items
- `/zones` — GET list, POST create garden zones
- `/zones/:id` — PATCH update, DELETE
- `/zones/:id/plants` — POST place plant at x/y position
- `/zones/:id/plants/:plantId` — PATCH move, DELETE remove

## AI Schedule Pipeline (Three-Tier)

`POST /api/plants/:id/schedule` generates via `scheduleWithQA.ts`:
1. **Tier 1 — Plant tag data**: extracted by Claude from photo (20+ fields)
2. **Tier 2 — Perenual species data**: watering benchmarks, hardiness, pruning months
3. **Tier 3 — Trefle botanical facts**: min survival temp, soil humidity, drought tolerance
4. **Tier 4 — Climate profile**: NRC zone, ERA5 frost dates, growing season length
5. **QA engine**: schema validation → horticultural guardrails → cross-source consistency → retry (max 2)
6. **QA logged** to `schedule_qa_log` table

## Orval Codegen Convention

Mutations with body: `{ data: bodyObj }` pattern
Mutations with ID-only params: `{ paramName }` directly

See the `pnpm-workspace` skill for workspace structure details.
