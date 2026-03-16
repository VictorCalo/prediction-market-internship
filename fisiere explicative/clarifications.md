# Prediction Markets — Architectural Clarifications & Decisions

> This is a living document. Items are added progressively as architectural decisions are made.
> The guiding principle throughout is **simplicity**: every choice should be easy to explain, easy to maintain, and appropriate for the scale of this project.

---

## Core Principle

> **"If you can explain it in one sentence, it's the right choice."**

Since this is an internship submission, the applicant must be able to defend every architecture decision in a face-to-face discussion. Clever or complex solutions are a liability unless they solve a real problem.

---

## Item 1 — Simplicity over Complexity

**Decision:** Always choose the simpler of two technically equivalent options.

**Rationale:** The evaluation criteria explicitly includes code quality and maintainability. A senior developer reviewing an intern's code will be more impressed by clear, readable logic than by premature optimization or over-engineering.

**Examples:**
- Use **SQLite** (via `bun:sqlite`) instead of PostgreSQL or MongoDB. No server to spin up, zero configuration, perfectly sufficient for this scale.
- Use **polling** (a `setInterval` that refetches data every few seconds) for real-time updates instead of WebSockets. Polling is easier to implement, easier to debug, and completely appropriate given the update frequency required.
- Use **JWT Bearer token în localStorage** (furnizat de starter) în loc de cookie sessions mai complexe cu gestionare expirare.

---

## Item 2 — Recommended Tech Stack

**Backend:** Bun + Elysia + @elysiajs/jwt + Drizzle ORM + SQLite (bun:sqlite)
**Frontend:** TanStack Start + React 19 + TanStack Router (file-based) + TanStack Form + Tailwind CSS 4 + shadcn/ui

> **Notă revizuire (2026-03-11):** Stack-ul frontend a fost actualizat față de planul inițial pentru a fi consistent cu starter-ul furnizat de Themeisle în "fisiere ajutatoare". Starter-ul folosește TanStack Start + TanStack Router, nu Vite SPA + React Router v6.

**Why not [X]?**
- No Redis — not needed; SQLite handles the load fine
- No MongoDB — relational data (users, markets, bets) fits naturally in a relational schema
- No React Router v6 — starter-ul Themeisle folosește TanStack Router; inconsistența ar crea confuzie
- No TanStack Query — starter-ul folosește useState/useEffect; adăugarea TQ ar crea inconsistență cu codul existent
- No cookie sessions — starter-ul folosește JWT Bearer în localStorage; simplu, fără @elysiajs/cookie
- No Vanilla CSS — Tailwind produce UI consistent cu efort minim
- No Redux/Zustand — useState nativ este suficient la această scală
- No Docker (în dev) — Bun + SQLite nu necesită servicii externe; `bun run dev` este suficient

---

## Item 3 — Architecture & Technology Stack (revizuit 2026-03-11)

### Top-Level Structure: Monorepo, Two Apps

```
(rădăcina proiectului)/
├── server/       ← REST API server (port 4001)
├── client/       ← TanStack Start app (port 3000)
├── submission/   ← required by the test
└── docker-compose.yml  ← pentru submission/review
```

> **Schimbare față de planul inițial:** folderele sunt `server/` și `client/`, nu `backend/` și `frontend/`. Aceasta este structura din starter-ul Themeisle.

Clean separation of concerns. The two apps communicate exclusively via HTTP.

---

### Layer 1 — Backend

| Decision | Choice | Why |
|---|---|---|
| Runtime | **Bun** | Furnizat în starter; fast, modern |
| Framework | **Elysia** | Furnizat în starter; type-safe, clean route definitions |
| Database | **SQLite** | Zero config, file-based, perfect for this scale |
| ORM | **Drizzle ORM** | Lightweight, type-safe, SQL-like syntax |
| Auth | **JWT (@elysiajs/jwt)** | Furnizat în starter; Bearer token în localStorage |
| API style | **REST** | Universally understood, maps cleanly to CRUD |
| Port | **4001** | Definit în server/.env |

The backend's only job: expose a clean REST API.

---

### Layer 2 — Frontend

| Decision | Choice | Why |
|---|---|---|
| Framework | **TanStack Start** | Furnizat în starter; framework full-stack React |
| Runtime | **React 19** | Versiunea din starter |
| Routing | **TanStack Router (file-based)** | Furnizat în starter; `src/routes/` = pagini |
| Forms | **TanStack Form** | Furnizat în starter; folosit în Login/Register |
| Styling | **Tailwind CSS 4** | Furnizat în starter; `@import "tailwindcss"` |
| HTTP client | **fetch** (native) | Centralizat în `src/lib/api.ts` |
| Real-time | **setInterval în useEffect** | Polling la 5s — consistent cu starter-ul |
| State | **React useState** (local only) | No Redux, no Zustand |
| Port | **3000** | Definit în client/package.json |

The frontend's only job: display data and collect user input.

---

### Layer 3 — Data Flow

```
Browser (TanStack Start, port 3000)
  │
  │  HTTP direct (Authorization: Bearer <JWT>)
  ▼
Elysia API Server (Bun, port 4001)
  │
  │  SQL queries via Drizzle ORM
  ▼
SQLite Database (server/database.sqlite)
```

Linear, zero hops. Any request can be traced end-to-end in minutes.

---

### Layer 4 — Authentication Model

```
User logs in/registers → Server signs JWT (userId, exp: 7d)
                       → Return { token, user }
Frontend stores:         localStorage.setItem("auth_token", token)
User makes request:      Authorization: Bearer <token>
                       → authMiddleware.derive() verifies JWT
                       → Fetches user from DB
                       → Attaches user to Elysia context
Logout:                  localStorage.removeItem("auth_token")
                         navigate({ to: "/auth/login" })
```

No sessions table. Admin vs. user is a `role` column on the `users` table.

---

### Layer 5 — Real-Time Strategy

```
setInterval polls every 5 seconds:
  GET /api/markets → fresh odds + totals

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 5000);
    return () => clearInterval(interval);
  }, [deps]);
```

Consistent cu codul starter. Satisface complet cerința "within a few seconds". WebSockets sunt overkill.

---

## Item 4 — Open Questions Addressed

During the design phase, several questions arose. Here are the documented decisions, optimized strictly for simplicity.

| # | Question | Decision | Rationale |
|---|---|---|---|
| 1 | Computing odds | **Computed from bets** | `SUM(bets.amount) WHERE outcome_id = X` la query time — consistent cu starter-ul. Nu există coloana `pool` pe outcomes. |
| 2 | Market resolution | **FK on markets table** | Simple, one-query check (`resolved_outcome_id`). No separate audit table needed. |
| 3 | Payout calculation | **Store on resolution** | Admin resolve triggers a one-time calculation. Reads later are fast and historically stable. |
| 4 | Filtering/Sorting | **Query params** | Standard REST pattern (`GET /api/markets?status=active&sort=date`). |
| 5 | Bet response | **Return just `{success: true}`** | The frontend re-polls existing `GET` routes for fresh data; keeps controllers tiny. |
| 6 | CORS | **@elysiajs/cors cu `origin: "*"`** | Frontend la `:3000` apelează direct backend-ul la `:4001`. Nu există proxy Vite. `@elysiajs/cors` cu `origin: "*"` în dev. |
| 7 | Archive vs Resolve | **Two separate endpoints** | Different business logic -> different endpoints. Clearer intent. |
| 8 | Chart library | **Custom CSS bars** | Two HTML `<div>` tags with `style={{ width: 'X%' }}`. Zero dependencies. |
| 9 | Create Market UI | **Separate page** | Simpler state management and routing than a modal. |
| 10 | Admin UI | **Conditional rendering** | Hide/show buttons based on `user.role === 'admin'`. Avoids duplicating pages. |
| 11 | bet vs resolve race condition | **Backend transaction check** | Simple DB transaction checking `market.status` before inserting the bet. |
| 12 | Allowing multiple bets | **Yes** | Simpler (just unconstrained `INSERT`). Matches real world. |
| 13 | Creator can bet | **Yes** | Simpler. The requirements don't forbid it. |

---

---

## Item 5 — Additional Decisions (from implementation phase)

| # | Question | Decision | Rationale |
|---|---|---|---|
| 14 | Leaderboard metric | **`total_winnings` column on users** | `balance` fluctuates; cumulative winnings require a separate counter updated once at resolution. |
| 15 | Password hashing | **`Bun.password.hash()` built-in** | No extra package (`bcryptjs`) needed — Bun ships with this natively. |
| 16 | SQLite driver | **`bun:sqlite` built-in** | `better-sqlite3` is a Node.js package and should NOT be installed in a Bun project. |
| 17 | ORM migrations | **`drizzle-kit generate` + `drizzle-kit migrate`** | Requires a `drizzle.config.ts` at the backend root; must be created before running generate. |
| 18 | Elysia context extension | **`.derive()` plugin pattern** | Elysia does not allow arbitrary `ctx.user = ...` assignment; context must be extended via `.derive({ as: 'scoped' }, ...)`. |
| 19 | API key auth scope | **Session-only for key management** | A Bearer token holder must NOT be able to regenerate their own key — only a password-authenticated session can. Separate `sessionOnlyPlugin` from `authPlugin`. |
| 20 | Result classification | **Use `market.status` first** | `payout === amount` means refund only if `market.status === 'archived'`; in a resolved market with a sole winner, payout also equals amount — checking status avoids mis-classification. |
| 21 | Docker | **Păstrat pentru submission, nu pentru dev** | Docker compose este furnizat în starter și păstrat pentru ca reviewer-ii să poată rula `docker compose up`. Dezvoltarea se face local cu `bun run dev`. |
| 22 | Seed data | **Balances derived from bets** | User balances in the seed script must be calculated from the actual bets inserted, not hardcoded arbitrarily. |
| 23 | Starter code | **Folosit ca bază, extins** | Starter-ul Themeisle (`fisiere ajutatoare/`) este copiat ca punct de start. Schema se extinde cu role/balance/payout/api_keys. Codul existent nu se rescrie, ci se extinde. |
| 24 | Frontend routing | **TanStack Router file-based** | `routeTree.gen.ts` este auto-generat. Pagini noi = fișiere noi în `src/routes/`. Nu se editează `routeTree.gen.ts` manual. |
| 25 | Odds calculation | **Computed from bets (no pool counter)** | Starter-ul calculează odds din `SUM(bets.amount)` per outcome la query time. Nu există coloana `pool` pe outcomes. Mai simplu pentru implementare, suficient la această scală. |

---

*Document revizuit la 2026-03-11 pentru a alinia cu starter-ul real furnizat de Themeisle. Toate deciziile sunt capturate în `clarifications.md`, `architecture.md`, `ui-design.md` și `implementation-plan.md`.*
