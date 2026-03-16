---
description: Prediction market web application - Themeisle internship challenge
globs: "**/*.ts,**/*.tsx,**/*.json,**/*.sql"
alwaysApply: true
---

# Build & Test Commands

```bash
cd server && bun run dev          # Start backend on port 4001
cd client && bun run dev          # Start frontend on port 3000
cd server && bun run db:generate  # Generate Drizzle migration files
cd server && bun run db:migrate   # Apply migrations to database.sqlite
cd server && bun run db:seed      # Seed demo data (available after Phase 8)
cd server && bun run db:reset     # Reset + reseed database
cd server && bun test             # Run backend tests (bun built-in)
```

# Architecture

**Monorepo Structure**: Two independent apps communicating via HTTP.

**Backend** (`server/`) — port 4001:
- Bun runtime + **Elysia** framework (NOT Express, NOT Bun.serve directly)
- **Drizzle ORM** + `bun:sqlite` (NOT better-sqlite3, NOT raw SQL)
- JWT authentication via `@elysiajs/jwt` — Bearer token in `localStorage`
- REST API: `/api/auth/*`, `/api/markets/*`, `/api/users/*`, `/api/admin/*`
- Auth middleware via `.derive()` plugin pattern (NOT ctx.user assignment)

**Frontend** (`client/`) — port 3000:
- React 19 + **TanStack Start** + **TanStack Router** (file-based routing)
- Routes live in `client/src/routes/` — `routeTree.gen.ts` is AUTO-GENERATED
- State: `useState` + `useEffect` + direct `api.ts` fetch calls (NOT TanStack Query)
- Real-time: `setInterval` polling every 5s (NOT WebSockets, NOT SSE)
- Styling: Tailwind CSS 4 + shadcn/ui (`bunx shadcn add <component>` from `client/`)

**Database** (`server/database.sqlite`):
- Tables: `users`, `markets`, `market_outcomes`, `bets`, `api_keys` (bonus)
- Odds computed from `SUM(bets.amount)` per outcome — no `pool` column
- Auth: `resolvedOutcomeId` (NOT `winningOutcomeId`)

# Critical Rules

- **Auth**: JWT token stored as `auth_token` in localStorage. Header: `Authorization: Bearer <token>`
- **No cookies**: No `@elysiajs/cookie`, no `sessions` table
- **Ports**: backend=4001, frontend=3000, VITE_API_URL=http://localhost:4001
- **Drizzle imports**: `from 'drizzle-orm/bun-sqlite'` (NOT `drizzle-orm/better-sqlite3`)
- **Migrations folder**: `server/drizzle/` (NOT `src/db/migrations/`)

# Code Style

**TypeScript**: Strict mode, ES2022 target  
**Naming**: camelCase (functions/vars), PascalCase (components/types)  
**Error format**: `{ "error": "message" }` with correct HTTP status codes  
**Formatting**: `oxfmt` for server, `eslint` for client  

See `server/AGENTS.md` and `client/AGENTS.md` for folder-specific details.

# Demo Accounts (after `bun run db:reset`)

| User   | Password  | Role  | Balance  | Total Winnings |
|--------|-----------|-------|----------|----------------|
| admin  | admin123  | admin | $1000.00 | $0.00          |
| alice  | alice123  | user  | $1150.00 | $1300.00       |
| bob    | bob123    | user  | $400.00  | $200.00        |
| carol  | carol123  | user  | $500.00  | $300.00        |
| david  | david123  | user  | $450.00  | $300.00        |
| emma   | emma123   | user  | $600.00  | $300.00        |
| frank  | frank123  | user  | $350.00  | $0.00          |
| grace  | grace123  | user  | $750.00  | $600.00        |
| henry  | henry123  | user  | $600.00  | $300.00        |
| isabel | isabel123 | user  | $300.00  | $0.00          |
| jack   | jack123   | user  | $600.00  | $300.00        |
| kate   | kate123   | user  | $750.00  | $700.00        |
| liam   | liam123   | user  | $500.00  | $300.00        |
| mia    | mia123    | user  | $750.00  | $300.00        |
| noah   | noah123   | user  | $400.00  | $0.00          |

Money conservation: `SUM(users.balance) + SUM(pending_bets.amount) = 15000` (15 users × $1000 starting balance)  
Markets: 8 active · 8 resolved · 4 archived = 20 total
