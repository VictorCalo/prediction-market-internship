# Prediction Markets — Detailed Architecture

> **Author:** Victor
> **Created:** 2026-03-10
> **Status:** Finalized — ready for implementation
> **Companion docs:** [requirements.md](./requirements.md) | [clarifications.md](./clarifications.md) | [implementation-plan.md](./implementation-plan.md) | [test-plan.md](./test-plan.md)

---

## Table of Contents

1. [High-Level Overview](#1-high-level-overview)
2. [Tech Stack](#2-tech-stack)
3. [Folder Structure](#3-folder-structure)
4. [Database Schema](#4-database-schema)
5. [API Endpoints](#5-api-endpoints)
6. [Frontend Pages & Components](#6-frontend-pages--components)
7. [Authentication Flow](#7-authentication-flow)
8. [Betting & Odds Logic](#8-betting--odds-logic)
9. [Market Resolution & Payout Logic](#9-market-resolution--payout-logic)
10. [Real-Time Strategy](#10-real-time-strategy)
11. [Data Flow Diagram](#11-data-flow-diagram)
12. [Key Design Decisions](#12-key-design-decisions)
13. [Error Handling Strategy](#13-error-handling-strategy)
14. [UI/UX Requirements](#14-uiux-requirements)
15. [Database Indexes](#15-database-indexes)
16. [Bonus Task — API Keys](#16-bonus-task--api-keys)
17. [Seed Data Script](#17-seed-data-script)

---

## 1. High-Level Overview

The application is a **monorepo with two independent apps** that communicate exclusively via HTTP:

```
prediction-markets/
├── server/      ← REST API server  (Bun + Elysia + Drizzle ORM + SQLite)
├── client/      ← TanStack Start App  (React 19 + TanStack Router + Tailwind CSS)
└── submission/  ← Demo materials   (video/screenshots + README)
```

**Guiding principle:** Every decision must be explainable in one sentence. Simplicity is the primary evaluation criterion.

---

## 2. Tech Stack

### Backend

| Layer | Choice | Reason |
|---|---|---|
| Runtime | **Bun** | Fast, modern, drop-in Node.js replacement |
| Framework | **Elysia** | Type-safe, minimal, clean route definitions |
| Database | **SQLite** | Zero config, file-based, perfect for this scale |
| ORM | **Drizzle ORM** | Lightweight, type-safe, SQL-like syntax |
| Auth | **JWT via `@elysiajs/jwt`** | Bearer token în `localStorage` — simplu, fără cookie management |
| Validation | **Elysia TypeBox** | Built-in to Elysia, schema validation on all inputs |
| Password hashing | **`Bun.password`** | Built into Bun natively — nu instala `bcryptjs` |
| API style | **REST** | Universally understood, maps cleanly to CRUD |
| Port | **4001** | Definit în `server/.env` |

### Frontend

| Layer | Choice | Reason |
|---|---|---|
| Framework | **TanStack Start** | Full-stack React framework din starter-ul Themeisle |
| Runtime framework | **React 19** | Versiunea furnizată în starter |
| Routing | **TanStack Router** | File-based routing (`src/routes/`) — fișierele definesc rutele automat |
| Forms | **TanStack Form** | Furnizat în starter, folosit în Login/Register/CreateMarket |
| Styling | **Tailwind CSS 4** | Configurat via `@tailwindcss/vite`; sintaxă `@import "tailwindcss"` |
| UI Components | **shadcn/ui** (`radix-lyra` style) | Componente pre-existente în `client/src/components/ui/` |
| HTTP client | **fetch** (native) | Centralizat în `client/src/lib/api.ts` |
| State | **React useState + useEffect** | Pattern consistent cu codul starter |
| Real-time | **setInterval în useEffect** | Polling la 5s — simplu, fără dependențe extra |
| Charts | **Custom CSS bars** | `<div style={{ width: 'X%' }}>` — zero dependențe |
| Port | **3000** | Definit în `client/package.json` |

### What we are NOT using (and why)

| Rejected | Reason |
|---|---|
| WebSockets / SSE | Polling satisface cerința; WebSockets adaugă complexitate |
| PostgreSQL / MongoDB | SQLite este suficient; nu necesită server extern |
| React Router v6 | Starter-ul Themeisle folosește TanStack Router |
| TanStack Query | Starter-ul folosește useState/useEffect; polling cu setInterval |
| Cookie sessions | Starter-ul folosește JWT Bearer în localStorage |
| `@elysiajs/cookie` | Nu e nevoie — nu folosim cookie sessions |
| `better-sqlite3` | Folosim `bun:sqlite` built-in |
| `bcryptjs` | Folosim `Bun.password` built-in |
| Recharts / Chart.js | Custom CSS bars acoperă cerința fără dependențe |

---

## 3. Folder Structure

### Backend (`server/`)

```
server/
├── src/
│   ├── api/
│   │   ├── handlers.ts            ← Toate handler-ele de rute (funcții async)
│   │   ├── auth.routes.ts         ← POST /register, POST /login, GET /me
│   │   ├── markets.routes.ts      ← GET/POST /markets, GET /markets/:id, POST /:id/bets
│   │   ├── admin.routes.ts        ← POST /admin/markets/:id/resolve, /archive  [Faza 5]
│   │   └── users.routes.ts        ← GET /users/me/bets, GET /leaderboard       [Faza 6]
│   ├── db/
│   │   ├── schema.ts              ← Drizzle table definitions (extinsă cu role/balance/payout)
│   │   ├── index.ts               ← SQLite connection + Drizzle instance (singleton)
│   │   ├── migrate.ts             ← Migration runner
│   │   └── seed.ts                ← Demo data script (bun run db:reset)
│   ├── lib/
│   │   ├── auth.ts                ← hashPassword, verifyPassword, getUserById
│   │   ├── odds.ts                ← calculateUserWinnings, calculateTotalWinnings
│   │   └── validation.ts          ← validateRegistration, validateMarketCreation, validateBet
│   ├── middleware/
│   │   └── auth.middleware.ts     ← JWT Bearer + API key verification (derive plugin)
│   └── plugins/
│       └── jwt.ts                 ← @elysiajs/jwt plugin configuration
├── drizzle/                       ← Auto-generate migration files (bun run db:generate)
├── drizzle.config.ts
├── index.ts                       ← Elysia app entry point
├── reset-password.ts              ← Utilitar CLI pentru reset parole
├── .env.example                   ← DB_FILE_NAME, JWT_SECRET, PORT
├── package.json
└── tsconfig.json
```

### Frontend (`client/`)

```
client/
├── src/
│   ├── routes/                    ← TanStack Router file-based routing
│   │   ├── __root.tsx             ← Root layout (Navbar, AuthProvider, devtools)
│   │   ├── index.tsx              ← Dashboard (/)
│   │   ├── auth/
│   │   │   ├── login.tsx          ← (/auth/login)
│   │   │   ├── register.tsx       ← (/auth/register)
│   │   │   └── logout.tsx         ← (/auth/logout)
│   │   ├── markets/
│   │   │   ├── new.tsx            ← (/markets/new)
│   │   │   └── $id.tsx            ← (/markets/$id)
│   │   ├── profile.tsx            ← (/profile)        [Faza 6]
│   │   └── leaderboard.tsx        ← (/leaderboard)    [Faza 6]
│   ├── components/
│   │   ├── ui/                    ← shadcn/ui components (button, card, badge, etc.)
│   │   ├── market-card.tsx        ← MarketCard cu admin buttons
│   │   ├── navbar.tsx             ← Navbar cu balance polling  [Faza 2]
│   │   ├── pagination.tsx         ← Prev/Next component        [Faza 3]
│   │   └── confirm-dialog.tsx     ← Modal confirmare admin     [Faza 5]
│   ├── lib/
│   │   ├── api.ts                 ← ApiClient cu toate fetch() calls
│   │   ├── auth-context.tsx       ← AuthProvider + useAuth hook (localStorage JWT)
│   │   └── utils.ts               ← cn() helper pentru Tailwind
│   ├── router.tsx                 ← createRouter config
│   ├── routeTree.gen.ts           ← AUTO-GENERAT de Vite plugin — NU edita manual
│   └── styles.css                 ← Tailwind CSS 4 + shadcn theme variables
├── components.json                ← shadcn config (style: radix-lyra)
├── vite.config.ts                 ← TanStack Start + Tailwind + Nitro plugins
├── tsconfig.json
└── package.json
```

> **Important:** `routeTree.gen.ts` este regenerat automat de pluginul TanStack Router din Vite ori de câte ori salvezi un fișier din `src/routes/`. Nu-l edita manual și nu-l include în instrucțiunile de cod.

---

## 4. Database Schema

> **Notă:** Schema starter-ului Themeisle a fost extinsă în Faza 1. Coloanele marcate cu `[NOU]` au fost adăugate față de starter.

### Table: `users`

| Column | Type | Drizzle | Notes |
|---|---|---|---|
| `id` | INTEGER | PK, autoIncrement | |
| `username` | TEXT | unique, notNull | |
| `email` | TEXT | unique, notNull | |
| `password_hash` | TEXT | notNull | `Bun.password.hash()` output |
| `role` | TEXT | default 'user' | `'user'` \| `'admin'` **[NOU]** |
| `balance` | REAL | default 1000 | Balanță spendabilă curentă **[NOU]** |
| `total_winnings` | REAL | default 0 | Câștiguri cumulate — pentru leaderboard **[NOU]** |
| `created_at` | TIMESTAMP | $defaultFn | |
| `updated_at` | TIMESTAMP | $defaultFn | |

> **De ce `total_winnings` separat de `balance`?**
> `balance` crește și scade cu pariurile. Leaderboard-ul necesită *câștiguri cumulate*, nu balanță curentă. Fără această coloană, un user care a câștigat 500 și a pierdut 300 ar fi clasat după `balance - 1000 = 200`, nu după câștigurile totale de 500.

---

### Table: `markets`

| Column | Type | Drizzle | Notes |
|---|---|---|---|
| `id` | INTEGER | PK, autoIncrement | |
| `title` | TEXT | notNull | Întrebarea pieței |
| `description` | TEXT | nullable | Detalii opționale |
| `status` | TEXT | default 'active' | `'active'` \| `'resolved'` \| `'archived'` **[EXTINS]** |
| `created_by` | INTEGER | FK → users.id | Creatorul pieței |
| `resolved_outcome_id` | INTEGER | FK → market_outcomes.id, nullable | Setat la rezolvare |
| `created_at` | TIMESTAMP | $defaultFn | |

---

### Table: `market_outcomes`

| Column | Type | Drizzle | Notes |
|---|---|---|---|
| `id` | INTEGER | PK, autoIncrement | |
| `market_id` | INTEGER | FK → markets.id | Piața părinte |
| `title` | TEXT | notNull | e.g. `'Yes'`, `'No'`, `'Maybe'` |
| `position` | INTEGER | notNull | Ordine de afișare |

> **Odds sunt calculate dinamic** — nu există coloana `pool`. Odds-urile se calculează din `SUM(bets.amount) WHERE outcome_id = X` la fiecare query. Mai simplu pentru implementare, suficient pentru scala acestui proiect.

---

### Table: `bets`

| Column | Type | Drizzle | Notes |
|---|---|---|---|
| `id` | INTEGER | PK, autoIncrement | |
| `user_id` | INTEGER | FK → users.id | |
| `market_id` | INTEGER | FK → markets.id | Denormalizat pentru conveniență |
| `outcome_id` | INTEGER | FK → market_outcomes.id | |
| `amount` | REAL | notNull | Suma pariată |
| `payout` | REAL | nullable | `null`=pending, `0`=pierdut, `>0`=câștigat/refundat **[NOU]** |
| `created_at` | TIMESTAMP | $defaultFn | |

---

### Table: `api_keys` [NOU — Bonus Faza 9]

| Column | Type | Drizzle | Notes |
|---|---|---|---|
| `id` | INTEGER | PK, autoIncrement | |
| `user_id` | INTEGER | FK → users.id | Proprietarul cheii |
| `key` | TEXT | unique, notNull | `pm_` + UUID fără liniuțe |
| `created_at` | TIMESTAMP | $defaultFn | |

Un user are maxim o cheie (regenerarea șterge cea veche).

---

### Entity Relationship Diagram

```
users ──────────────────── markets
  │    (created_by)           │
  │                           │ (market_id)
  │                    market_outcomes ◄──── bets ────► users
  │                           │  (resolved_outcome_id)    │
  └───────────────────────────┘                           │
         markets.resolved_outcome_id                      │
                                                      api_keys
                                                    (bonus Faza 9)
```

> **Schimbare față de planul inițial:** Nu există tabel `sessions`. Autentificarea folosește JWT Bearer token în `localStorage`, nu cookie sessions.

---

## 5. API Endpoints

### Authentication — `/api/auth`

| Method | Path | Auth | Body | Response |
|---|---|---|---|---|
| POST | `/api/auth/register` | None | `{ username, email, password }` | `{ token, user }` |
| POST | `/api/auth/login` | None | `{ identifier, password }` | `{ token, user }` |
| GET | `/api/auth/me` | Bearer JWT | — | `{ user }` or `401` |

---

### Markets — `/api/markets`

| Method | Path | Auth | Query Params | Body | Response |
|---|---|---|---|---|---|
| GET | `/api/markets` | None | `status`, `sort`, `page` | — | `{ markets[], total, page, totalPages }` |
| POST | `/api/markets` | JWT | — | `{ title, outcomes[] }` | `{ market }` |
| GET | `/api/markets/:id` | None | — | — | `{ market, outcomes[], totalPool }` |

**Query params for GET /api/markets:**
- `status`: `active` \| `resolved` \| `archived` (default: `active`)
- `sort`: `date` \| `pool` \| `participants` (default: `date`)
- `order`: `asc` \| `desc` (default: `desc`)
- `page`: integer (default: `1`, 20 items per page)

**How `participants` count is calculated:**
`participants` is a derived value — not stored in the schema. It is computed at query time as `COUNT(DISTINCT bets.user_id) WHERE bets.market_id = market.id`. It is included in the `GET /api/markets` and `GET /api/markets/:id` responses as a `participants` field alongside each market object. Sorting by participants uses `ORDER BY participants DESC` in the SQL query.

---

### Bets — `/api/markets/:id/bets`

| Method | Path | Auth | Body | Response |
|---|---|---|---|---|
| POST | `/api/markets/:id/bets` | JWT | `{ outcome_id, amount }` | `{ success: true }` |

**Validations (server-side):**
- `amount` must be a positive number
- `amount` must not exceed `user.balance`
- `market.status` must be `'active'`
- `outcome_id` must belong to the market

---

### Users — `/api/users`

| Method | Path | Auth | Query Params | Response |
|---|---|---|---|---|
| GET | `/api/users/me/bets` | JWT | `status`, `page` | `{ bets[], total, totalPages }` |
| GET | `/api/leaderboard` | None | `page` | `{ users[], total, totalPages }` |

---

### Admin — `/api/admin`

| Method | Path | Auth | Body | Response |
|---|---|---|---|---|
| POST | `/api/admin/markets/:id/resolve` | Admin | `{ resolved_outcome_id }` | `{ success: true }` |
| POST | `/api/admin/markets/:id/archive` | Admin | — | `{ success: true }` |

---

## 6. Frontend Pages & Components

### Pages

| Page | Route | Key features |
|---|---|---|
| `Login` | `/auth/login` | Register + login forms, tab switcher |
| `Dashboard` | `/` | Market cards, active/resolved tabs, sort dropdown, pagination, polling |
| `MarketDetail` | `/markets/:id` | Odds bar chart, current odds %, bet form, outcome list |
| `CreateMarket` | `/markets/new` | Title input, dynamic outcome list (add/remove), submit |
| `Profile` | `/profile` | Two tables: active bets (with live odds) + resolved bets (win/loss badge), paginated separately |
| `Leaderboard` | `/leaderboard` | Ranked table: position, username, total winnings |

---

### Shared Components

| Component | Used by | What it does |
|---|---|---|
| `Navbar` | All pages | Logo, nav links, current user balance (polled), logout button |
| `MarketCard` | Dashboard | Title, creator, outcomes with odds bars, status badge, Place Bet link |
| `OddsBar` | MarketCard, MarketDetail | Visual CSS bar: `<div style={{ width: `${pct}%` }}>` |
| `BetForm` | MarketDetail | Outcome radio buttons, amount input, client-side + server-side validation feedback, submit |
| `Pagination` | Dashboard, Profile, Leaderboard | Prev/Next buttons with current page indicator |
| `ProtectedRoute` | App router | Wraps pages that require login; redirects to `/login` |
| `ConfirmDialog` | Admin actions | Modal confirmation before destructive actions (resolve, archive) |

**Note on Navbar balance polling:**
`useCurrentUser` refetches every 5 seconds via TanStack Query so the displayed balance stays in sync after bets are placed or markets are resolved — without requiring a page reload.

**Note on Win/Loss badge logic (Profile page):**
- `bet.payout === null` → **Pending** (market not yet resolved)
- `bet.payout > 0` → **Won** (green badge)
- `bet.payout === 0` → **Lost** (red badge)

---

### Odds Calculation (Frontend Display)

Odds are calculated **on the frontend** from the raw pool data returned by the API:

```
outcomePercentage = (outcome.pool / totalPool) * 100
```

If `totalPool === 0`, display equal percentages (e.g. 50% / 50% for a Yes/No market).

---

## 7. Authentication Flow

```
REGISTER:
  POST /api/auth/register { username, email, password }
    → validateRegistration(username, email, password)
    → Check unique (email, username) → 409 dacă există
    → Bun.password.hash(password) → passwordHash
    → INSERT INTO users (username, email, passwordHash)
    → jwt.sign({ userId }) → JWT token (expiră în 7 zile)
    → Return { id, username, email, role, balance, totalWinnings, token }

LOGIN:
  POST /api/auth/login { email, password }
    → SELECT user WHERE email = ?
    → Bun.password.verify(password, user.passwordHash)
    → jwt.sign({ userId }) → JWT token
    → Return { id, username, email, role, balance, totalWinnings, token }

BROWSER STORAGE:
  La login/register, frontend face:
    localStorage.setItem("auth_token", token)
    localStorage.setItem("auth_user", JSON.stringify({ id, username, email, ... }))

AUTHENTICATED REQUEST:
  Browser trimite: Authorization: Bearer <JWT_token>
    → authMiddleware.derive() citește header-ul
    → jwt.verify(token) → { userId }
    → getUserById(userId) → user record complet
    → user injectat în context Elysia

LOGOUT:
  Frontend face:
    localStorage.removeItem("auth_token")
    localStorage.removeItem("auth_user")
    navigate({ to: "/auth/login" })
  (niciun API call necesar — JWT expiră natural)

GET /api/auth/me:
  Orice request autentificat
    → authMiddleware validează JWT
    → Return { id, username, email, role, balance, totalWinnings }
    → Frontend folosește pentru polling balanță (5s)
```

**Admin check:**
```
Guard pe adminRoutes:
  beforeHandle({ user, set }) {
    if (!user || user.role !== 'admin') {
      set.status = 403
      return { error: 'Forbidden' }
    }
  }
```

**API Key auth (Bonus Faza 9):**
```
Request cu API key:
  Authorization: Bearer pm_xxxx...
    → authMiddleware.derive() încearcă jwt.verify() → eșuează (nu e JWT)
    → Încearcă SELECT FROM api_keys WHERE key = token
    → Dacă găsit → user = apiKey.user
    → Dacă nu → { user: null } → 401
```

---

## 8. Betting & Odds Logic

### Placing a Bet (transaction)

```
BEGIN TRANSACTION
  1. SELECT market WHERE id = ? AND status = 'active'   ← race condition guard
  2. SELECT user WHERE id = ? AND balance >= amount      ← balance guard
  3. INSERT INTO bets (user_id, market_id, outcome_id, amount)
  4. UPDATE users SET balance = balance - amount WHERE id = ?
  5. UPDATE outcomes SET pool = pool + amount WHERE id = ?
COMMIT
```

If any step fails, the entire transaction is rolled back.

### Odds Calculation

Odds are **not stored** — they are derived from `outcome.pool` values:

```
totalPool = SUM of all outcome pools for the market
odds(outcome) = outcome.pool / totalPool   (as a percentage)
```

This is the **parimutuel** model — the simplest and most common model for prediction markets at this scale.

---

## 9. Market Resolution & Payout Logic

### Resolve (Admin Action)

```
BEGIN TRANSACTION
  1. UPDATE markets SET status = 'resolved', resolved_outcome_id = ? WHERE id = ?
  2. SELECT all bets WHERE market_id = ? AND outcome_id = resolved_outcome_id  ← winners
  3. Calculate total pool = SUM of all bets on this market
  4. Calculate each winner's share:
       payout(bet) = (bet.amount / winning_pool) * total_pool
  5. For each winning bet:
       UPDATE bets SET payout = calculated_payout WHERE id = ?
       UPDATE users SET balance = balance + payout, total_winnings = total_winnings + payout
  6. For each losing bet:
       UPDATE bets SET payout = 0 WHERE outcome_id != resolved_outcome_id AND market_id = ?
COMMIT
```

### Archive (Admin Action)

```
BEGIN TRANSACTION
  1. UPDATE markets SET status = 'archived' WHERE id = ?
  2. SELECT all bets WHERE market_id = ? (all unresolved bets)
  3. For each bet:
       UPDATE users SET balance = balance + bet.amount   ← full refund
       UPDATE bets SET payout = bet.amount               ← records the refund
COMMIT
```

### Payout Formula Example

```
Market: "Will Bitcoin reach 100k?"
  Yes pool: 200 USD  (Alice: 150, Bob: 50)
  No pool:  575 USD
  Total:    775 USD

Winning outcome: Yes

Alice's payout = (150 / 200) * 775 = 581.25 USD
Bob's payout   = (50  / 200) * 775 = 193.75 USD
```

---

## 10. Real-Time Strategy

**Method:** Client-side polling via `setInterval` în `useEffect`.

```tsx
// Pattern general de polling (consistent cu codul starter):
const [data, setData] = useState(null);
const [isLoading, setIsLoading] = useState(true);

const loadData = async (showLoading = false) => {
  if (showLoading) setIsLoading(true);
  try {
    const result = await api.getData();
    setData(result);
  } catch (err) {
    setError(err.message);
  } finally {
    if (showLoading) setIsLoading(false);
  }
};

useEffect(() => {
  loadData(true);  // primul load: arată loading
  const interval = setInterval(() => loadData(false), 5000);  // poll: fără spinner
  return () => clearInterval(interval);
}, [dependency]);

// Dashboard — polling market list
// MarketDetail — polling piață individuală
// Profile active bets — polling la 5s
// Navbar balance — polling /api/auth/me la 5s, doar când logat
```

**De ce nu TanStack Query sau WebSockets:**
- Polling cu `setInterval` este consistent cu codul starter furnizat de Themeisle
- Satisface complet cerința "within a few seconds"
- Polling este stateless pe server — fără connection management
- Ușor de debugat (vizibil în Network tab)
- WebSockets adaugă complexitate fără beneficiu real la această scală

---

## 11. Data Flow Diagram

```
┌─────────────────────────────────────────────────────────┐
│                        BROWSER                          │
│                                                         │
│  TanStack Start (React 19)                              │
│  ┌────────────────────────────────────┐                 │
│  │  Routes (src/routes/*.tsx)         │                 │
│  │  + useState/useEffect + setInterval│                 │
│  └────────────────────────────────────┘                 │
│        │                                                │
│  Auth: localStorage (auth_token JWT)                    │
│  Header: Authorization: Bearer <token>                  │
│        │ fetch('http://localhost:4001/api/...')          │
└────────┼────────────────────────────────────────────────┘
         │ HTTP direct (fără proxy Vite)
         │
┌────────┼────────────────────────────────────────────────┐
│        ▼            BUN RUNTIME                         │
│  ┌─────────────────────────────────────────────────┐    │
│  │              ELYSIA APP (port 4001)             │    │
│  │                                                 │    │
│  │  Plugins: @elysiajs/cors, @elysiajs/jwt         │    │
│  │  Middleware: authMiddleware (JWT + API key)     │    │
│  │  Guard: admin check (role === 'admin')          │    │
│  │                                                 │    │
│  │  Routes:                                        │    │
│  │   /api/auth/*    /api/markets/*                 │    │
│  │   /api/users/*   /api/admin/*                   │    │
│  │   /api/leaderboard                              │    │
│  │                                                 │    │
│  │  Drizzle ORM (SQL query builder)                │    │
│  └─────────────────────────────────────────────────┘    │
│        │ SQL queries                                     │
└────────┼────────────────────────────────────────────────┘
         │
┌────────▼───────────────┐
│    SQLite              │
│    database.sqlite     │
│                        │
│  Tables:               │
│   users (+ role/       │
│    balance/winnings)   │
│   markets              │
│   market_outcomes      │
│   bets (+ payout)      │
│   api_keys [Faza 9]    │
└────────────────────────┘
```

---

## 12. Key Design Decisions

| # | Decision | Choice | One-sentence rationale |
|---|---|---|---|
| 1 | Database | SQLite | Zero configuration, file-based, perfectly sufficient for demo scale |
| 2 | Real-time | Polling (5s) | Fully meets the requirement without WebSocket complexity |
| 3 | Auth | JWT Bearer + localStorage | Consistent cu starter-ul Themeisle; simplu, fără cookie management |
| 4 | Odds | Parimutuel (pool-based) | Division of total pool by stake — no complex algorithm, matches real-world prediction markets |
| 5 | Odds storage | Computed from bets (no pool column) | `SUM(bets.amount) WHERE outcome_id = X` la query time — consistent cu starter-ul; nu există coloana `pool` pe outcomes |
| 6 | Leaderboard metric | `total_winnings` column | Cumulative winnings, not net profit — updated once at resolution, O(1) read |
| 7 | Chart | Custom CSS bars | Two divs with percentage width — zero dependencies, meets the requirement |
| 8 | CORS | `@elysiajs/cors` cu `origin: "*"` | Frontend la `:3000` apelează direct backend-ul la `:4001` — CORS configurat pe server |
| 9 | Admin UI | Conditional rendering | `user.role === 'admin'` shows/hides buttons — no duplicate pages |
| 10 | Multi-outcome | Supported | Market can have 2+ outcomes (Yes/No/Maybe etc.) — matches the wireframe |
| 11 | Multiple bets | Allowed | Unconstrained INSERT — simpler, matches real-world behavior |
| 12 | Creator can bet | Allowed | Requirements don't forbid it — keeping it simple |
| 13 | Archive vs Resolve | Separate endpoints | Different business logic (refund vs payout) → different endpoints, clearer intent |
| 14 | Race condition | DB transaction | `BEGIN TRANSACTION` checks market.status before inserting bet — atomic, no extra infra |
| 15 | Validation | Elysia TypeBox | Built-in to Elysia — schema validation on all inputs, server-side, zero extra deps |

---

---

## 13. Error Handling Strategy

### API Error Response Format

All errors from the backend return a consistent JSON shape:

```json
{ "error": "Human-readable message describing what went wrong" }
```

### HTTP Status Codes Used

| Code | When |
|---|---|
| `200` | Success |
| `201` | Resource created (register, create market) |
| `400` | Bad request — invalid input, failed validation |
| `401` | Not authenticated — missing or expired session |
| `403` | Forbidden — authenticated but not admin |
| `404` | Resource not found (market, outcome) |
| `409` | Conflict — username already taken |
| `500` | Unexpected server error |

### Frontend Error Handling

- Every API call in `api.ts` checks `response.ok` and throws the parsed `error` message if not
- `useState` local error state surfaces errors in components — render an inline error message (not a crash)
- Form submissions display the server error message directly below the submit button
- No raw stack traces or `undefined` strings are ever shown to the user

### Client-Side Validation (before API call)

Performed in the component before `fetch` is called — gives instant feedback:

| Field | Rule |
|---|---|
| Username (register) | Non-empty, min 3 characters |
| Password (register) | Non-empty, min 6 characters |
| Market title | Non-empty, min 5 characters |
| Outcome labels | At least 2 outcomes, each non-empty |
| Bet amount | Must be a positive number, must not exceed current balance |

Server-side validation (TypeBox) re-validates everything — client validation is convenience only.

---

## 14. UI/UX Requirements

### Loading States
Every data-fetching component shows a loading indicator while the first fetch is in progress:
- Dashboard: skeleton cards or spinner
- MarketDetail: spinner while odds load
- Profile/Leaderboard: spinner

### Empty States
Every list handles the zero-items case gracefully:
- Dashboard (no markets): *"No markets yet. Be the first to create one!"* + Create Market button
- Profile (no bets): *"You haven't placed any bets yet."*
- Leaderboard (no resolved bets): *"No winners yet — be the first to win a market!"*

### Confirmation Dialogs for Destructive Actions
Admin actions that cannot be undone require an explicit confirmation:
- **Resolve market**: *"Are you sure you want to resolve this market with outcome [X]? This will distribute payouts and cannot be undone."*
- **Archive market**: *"Are you sure you want to archive this market? All bets will be refunded and the market will be closed."*

Implemented via the shared `ConfirmDialog` component.

### Responsive Design
- The layout must be usable on mobile screens (min width: 375px)
- Market cards stack vertically on small screens
- Tables on Profile/Leaderboard become scrollable horizontally on small screens

---

## 15. Database Indexes

Indexes are defined in `schema.ts` alongside the table definitions. They target columns used in WHERE clauses and ORDER BY clauses:

| Table | Column(s) | Reason |
|---|---|---|
| `markets` | `status` | Filtered on every dashboard load |
| `markets` | `created_at` | Sorted by date (default sort) |
| `bets` | `market_id` | JOINed on every market detail load |
| `bets` | `user_id` | Filtered on profile page |
| `bets` | `outcome_id` | JOINed during payout resolution |
| `sessions` | `user_id` | Looked up on every authenticated request |
| `sessions` | `expires_at` | Checked on every authenticated request |

Without these indexes, SQLite performs a full table scan for every query — fine at demo scale, but good practice to include.

---

## 16. Bonus Task — API Keys

**Decision: Include it.** The bonus task is well-scoped and the hint ("reuse the same endpoints") means zero extra backend logic. The auth middleware is the only addition.

### Extra DB Table: `api_keys`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | INTEGER | PK, AUTOINCREMENT | |
| `user_id` | INTEGER | FK → users.id, NOT NULL | Owner |
| `key` | TEXT | UNIQUE, NOT NULL | Random token (`bun crypto`) |
| `created_at` | INTEGER | NOT NULL | Unix timestamp |

One user can have one API key (regenerating replaces the old one).

### Auth Middleware Update

The existing auth middleware is extended to accept **either** a JWT Bearer token **or** an API key in the `Authorization: Bearer <token>` header:

```
AUTHENTICATED REQUEST (updated):
  1. Extract token from Authorization: Bearer <token> header
  2. Try to verify as JWT → look up user from decoded payload
  3. If not a valid JWT: check if token starts with 'pm_' → look up in api_keys table
  4. If neither: return 401 (or continue as unauthenticated for public routes)
  5. Attach user to context
```

This means **all existing endpoints work for both browser users and API consumers** — no duplication.

### New API Endpoint

| Method | Path | Auth | Body | Response |
|---|---|---|---|---|
| POST | `/api/users/me/api-key` | JWT only | — | `{ key }` |

The key is only shown once at generation. If the user regenerates, the old key is invalidated.

### Updated Folder Structure

```
frontend/src/pages/Profile.tsx  ← Add "API Key" section: show/regenerate key
```

---

## 17. Seed Data Script

**File:** `backend/seed.ts`
**Run with:** `bun run seed`

The seed script populates the database with realistic demo data for the submission video/screenshots. It is **idempotent** — running it twice does not create duplicates (it clears existing data first).

### Seed Data Contents

```
Users:
  - admin     (role: admin,  balance: 1000, total_winnings: 0)
  - alice     (role: user,   balance: 1450, total_winnings: 600)
  - bob       (role: user,   balance: 820,  total_winnings: 200)
  - carol     (role: user,   balance: 530,  total_winnings: 0)

Active Markets (3):
  - "Will Bitcoin reach 100k USD by end of 2025?"
      Yes: 400 USD pool, No: 600 USD pool
  - "Will it rain tomorrow in NYC?"
      Yes: 50 USD, No: 75 USD, Maybe: 100 USD
  - "Will the next iPhone support USB-C?"
      Yes: 300 USD, No: 100 USD

Resolved Markets (2):
  - "Will Bitcoin reach 50k by March 2025?" → resolved Yes
      alice won 300 USD, bob lost 100 USD
  - "Will Arsenal win the Premier League?" → resolved No
      carol lost 150 USD, alice won 300 USD

Archived Markets (1):
  - "Will Elon Musk tweet 10 times today?" → archived, all bets refunded
```

---

*This document is the single source of truth for architecture decisions. Implementation follows this spec exactly.*
