# PredictMarket — Development Phases

> For design choices and challenges faced during development, see [design_choices_and_challenges.md](./design_choices_and_challenges.md).
> This document focuses on the **implementation phases** — how the project was structured, built, and refined step by step.

---

## 1. Project Understanding

### Breaking Down the Requirements

Before writing any code, the requirements were decomposed into 8 core tasks:

| Task | What It Covers |
|------|----------------|
| Task 1 | Main dashboard — market listing, filtering, sorting, pagination, real-time odds |
| Task 2 | User profile — bet history (active vs resolved), pagination |
| Task 3 | Market detail — outcomes, odds, bet placement |
| Task 4 | Leaderboard — public ranking by total winnings |
| Task 5 | Role system — admin vs regular user |
| Task 6 | Admin resolution — selecting winning outcome |
| Task 7 | Payout logic — proportional distribution |
| Task 8 | User balance — starting balance, deduction, tracking |
| Bonus | API key authentication for programmatic access |

### Evaluation Focus

The challenge evaluates three criteria — **Functionality**, **User Experience**, and **Code Quality**. This influenced every decision: simplicity over cleverness, readability over compactness.

---

## 2. Phase 1 — Database & Data Model

### Schema Design

The database was designed around 5 core tables:

```
users ──────┐
             ├──> bets ──> market_outcomes
markets ────┘                    │
   │                             │
   └── market_outcomes ──────────┘
   
api_keys ──> users (bonus feature)
```

**Key decisions:**
- **No `pool` column on markets** — computed as `SUM(bets.amount)`. Avoids data duplication.
- **`resolvedOutcomeId`** on markets (not `winningOutcomeId`) — matches Drizzle schema conventions.
- **`payout` column on bets** — `NULL` = pending, `0` = lost, `> 0` = won or refunded. One column captures all states.
- **`totalWinnings` on users** — denormalized counter incremented on resolution. Avoids expensive aggregate queries for the leaderboard.

### Migrations

Drizzle's migration system (`drizzle-kit`):
1. Define schema in `src/db/schema.ts`
2. `bun run db:generate` → migration SQL files in `server/drizzle/`
3. `bun run db:migrate` → apply to `database.sqlite`

---

## 3. Phase 2 — Backend API

### Route Organization

Routes organized by domain, with separate files for routes and handlers:
```
src/api/
├── auth.routes.ts      → /api/auth/*
├── auth.handlers.ts    → register, login logic
├── markets.routes.ts   → /api/markets/*
├── markets.handlers.ts → CRUD + betting logic
├── users.routes.ts     → /api/users/*
├── users.handlers.ts   → bet history, leaderboard, API keys
├── admin.routes.ts     → /api/admin/*
└── admin.handlers.ts   → resolve, archive logic
```

**Why separate routes and handlers?**
- Routes define the HTTP contract (method, path, schema validation)
- Handlers contain the business logic
- This separation makes testing easier and keeps files focused

---

## 4. Phase 3 — Authentication & Authorization

### Auth Flow

```
Register → Hash password (Bun.password) → Create user → Generate JWT → Return token
Login    → Find user by email/username → Verify password → Generate JWT → Return token
```

**Login with email OR username:** Evaluators receive demo accounts with usernames (`admin`, `alice`). Accepting both eliminates friction.

### Middleware Pattern

Elysia's `.derive()` injects `user` (or `null`) into every handler's context. The middleware is **permissive** — it doesn't block unauthenticated requests, allowing public routes (market listing, leaderboard) to work without a token.

### Role-Based Access

Admin-only routes use a `beforeHandle` guard at the **route level** (not in the handler), making the authorization boundary visible in the routing layer:
```typescript
.guard({ beforeHandle({ user, set }) {
  if (!user || user.role !== "admin") { set.status = 403; return { error: "Forbidden" }; }
}})
```

---

## 5. Phase 4 — Frontend Structure

### Component Architecture

```
src/
├── components/
│   ├── ui/              → shadcn/ui primitives (Button, Card, Input...)
│   ├── navbar.tsx       → Sticky nav with live balance display
│   ├── market-card.tsx  → Market card with outcomes and odds bars
│   ├── pagination.tsx   → Reusable page controls
│   └── confirm-dialog.tsx → Admin action confirmation modal
├── lib/
│   ├── api.ts           → HTTP client wrapping all endpoints
│   ├── auth-context.tsx → React Context for global auth state
│   ├── usePolling.ts    → Custom hook for interval-based refresh
│   └── utils.ts         → Tailwind merge utility
└── routes/              → File-based routing (TanStack Router)
```

### The `usePolling` Hook

Instead of repeating `useEffect → fetch → setInterval → cleanup` in every page:

```typescript
usePolling(fetchFn, dependencies, intervalMs = 5000)
```

- Calls `fetchFn(true)` on mount (shows loading indicator)
- Background refresh via `setInterval` every 5 seconds (no loading indicator)
- Cleans up on unmount or dependency change
- Used in: dashboard, market detail, profile, navbar

---

## 6. Phase 5 — Frontend Pages & UX

### Pages Implemented

| Page | Key Features |
|------|-------------|
| **Dashboard** | Status tabs (active/resolved/archived), sorting, pagination, "Create Market" button |
| **Market Detail** | Outcome odds bars, bet form with validation, success animation (auto-dismiss 3s), admin Resolve/Archive |
| **Login** | Accepts email or username via single "identifier" field |
| **Register** | Password strength meter (Weak/Fair/Good/Strong) |
| **Profile** | Active bets + bet history tabs, SPA navigation links, balance sync |
| **Leaderboard** | Public (no login), trophy medals 🥇🥈🥉, user highlighting |
| **Create Market** | Title, description, 2-6 outcomes, optional closing date |

### Design Polish
- Subtle gradient backgrounds, card hover effects, gradient odds bars
- SVG logo icon, gradient text on titles
- Consistent color coding: green=won, red=lost, gray=refunded

---

## 7. Phase 6 — Testing

### Test Structure

| File | Tests | Focus |
|------|-------|-------|
| `api.test.ts` | 42 | Full API integration tests |
| `requirements.test.ts` | 64 | Tests mapped to the 8 required tasks |
| `improvements.test.ts` | 12 | Validation edge cases, pagination |

**Total: 118 tests, all passing.**

Tests run against a real Elysia server instance with a fresh SQLite database. Each suite sets up its own users/markets/bets. Edge cases covered: zero bets, negative amounts, duplicate outcomes, resolved market betting.

Backend-focused because the API is the critical business logic layer — frontend issues are caught via manual browser testing.

---

## 8. Phase 7 — Seed Data

The seed script (`db/seed.ts`) creates a realistic demo environment:
- **15 users** (1 admin + 14 regular) with diverse names
- **20 markets** across categories (8 active, 8 resolved, 4 archived)
- **Realistic bets** distributed with varying amounts
- **Resolved markets** with calculated payouts and updated balances

**Money conservation invariant:** `SUM(balances) + SUM(pending_bets) = 15,000` ($1,000 × 15 users)

Evaluators see a populated, realistic app on first launch.

---

## 9. Phase 8 — Quality Improvements

After the core implementation, a refinement pass targeted all three evaluation criteria:

### Functionality
- SQL-level sorting for pool/participants (scalability)
- Aggregated multiple bets from same user on resolved markets
- Admin Resolve/Archive buttons on market detail page

### User Experience
- Password strength indicator on registration
- Bet success animation with auto-dismiss
- SPA navigation (no page reloads)
- Sort order descriptive labels ("Newest first", "Largest pool")
- Leaderboard trophy medals and creation date on cards
- Live balance sync via auth context polling

### Code Quality
- Removed barrel file → direct imports
- Custom `usePolling` hook (DRY principle)
- Standardized error format `{ error: string }`
- Shared `PAGE_SIZE` constant
- DB-level filtering and sorting
- Try-catch on database transactions
- JSDoc comments on handler functions
