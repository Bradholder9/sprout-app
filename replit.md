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

## Artifacts

- `artifacts/api-server` — Express API server, port from `$PORT`, path `/api`
- `artifacts/sprout` — React mobile-first frontend, Wouter routing, basePath from `$BASE_URL`

## Shared Libraries

- `lib/api-spec` — OpenAPI spec + Orval codegen config
- `lib/api-client-react` — Generated React Query hooks + Zod schemas
- `lib/db` — Drizzle ORM schema + migrations (tables: users, plants, tasks, streaks, waitlist)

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

## Color System

| Token | Hex | Usage |
|-------|-----|-------|
| `cream` | `#f5f0e8` | App background |
| `forest` | `#1a3a2a` | Primary text, dark UI |
| `sage` | `#8aab8c` | Muted text, secondary |
| `sage-light` | `#d4e6d5` | Light accents |
| `terracotta` | `#c4622d` | CTAs, primary actions |
| `blush` | `#e8c5b0` | Warm accents |
| `border-color` | `#e8e4de` | Dividers |

## Fonts

- **Playfair Display** (serif) — headings
- **DM Sans** (sans) — body, labels

## App Screens

- `/sign-in`, `/sign-up` — Clerk auth with branded appearance
- `/onboarding` — 3-step: welcome, location/climate, preferences
- `/home` — Task dashboard with streak, weekly activity strip
- `/garden` — Plant grid view with filters
- `/add-plant` — 3-step: name, photo/tag, details
- `/plant/:plantId` — Plant profile with schedule
- `/discover` — Browse and search plants
- `/settings` — User profile and preferences

## API Routes

All prefixed `/api/`:
- `/users/me` — GET, PATCH user profile
- `/plants` — GET list, POST create (5-plant free limit)
- `/plants/:id` — GET, PATCH, DELETE
- `/plants/:id/schedule` — POST generate AI schedule
- `/tasks` — GET list (with filters)
- `/tasks/:id/complete`, `/tasks/:id/snooze` — POST
- `/ai/climate` — POST generate climate profile
- `/ai/extract-tag` — POST extract plant info from photo
- `/upload/image` — POST upload plant photo
- `/waitlist` — POST join waitlist
- `/dashboard/summary` — GET stats and weekly activity
- `/streak` — GET current streak

## Orval Codegen Convention

Mutations with body: `{ data: bodyObj }` pattern
Mutations with ID-only params: `{ paramName }` directly

See the `pnpm-workspace` skill for workspace structure details.
