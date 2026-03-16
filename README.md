# Prediction Markets

A full-stack prediction markets web application built as a Themeisle/Verti Studio internship challenge. Users can browse markets, place bets on outcomes, and track their performance on a public leaderboard. Admins can create markets, resolve them with payouts, or archive them with full refunds.

---

## Requirements

- **[Bun](https://bun.sh/) >= 1.0** (runtime for both backend and frontend)

---

## Setup & Running

### 1. Backend

```bash
cd server
bun install
bun run db:migrate
bun run db:seed
bun run dev
```

Backend starts on **http://localhost:4001**

### 2. Frontend

Open a second terminal:

```bash
cd client
bun install
bun run dev
```

Frontend starts on **http://localhost:3000**

---

## Demo Accounts

After running `bun run db:seed` (or `bun run db:reset` to wipe and reseed):

> **Note:** The login form uses **Email**, not username.

| Username | Email                 | Password | Role  | Balance | Total Winnings |
|----------|-----------------------|----------|-------|---------|----------------|
| admin    | admin@example.com     | admin123 | admin | ~$1000  | $0             |
| alice    | alice@example.com     | alice123 | user  | ~$900   | ~$750          |
| bob      | bob@example.com       | bob123   | user  | ~$675   | $0             |
| carol    | carol@example.com     | carol123 | user  | ~$450   | $0             |

---

## Features

### Markets
- Browse active, resolved, and archived prediction markets
- Sort by newest, oldest, most bets, or closing date
- Paginated listing with real-time odds that update every 5 seconds

### Betting
- Place bets on any outcome of an active market
- Odds calculated dynamically from the total amounts bet per outcome
- Balance is deducted immediately and shown live in the navbar

### Admin
- Create new markets with custom outcomes and closing dates
- **Resolve** a market: picks a winning outcome and distributes the prize pool proportionally to winners
- **Archive** a market: cancels it and refunds all bets in full

### Leaderboard
- Public leaderboard ranked by total winnings
- Medal badges for the top 3 users
- Your own row is highlighted when logged in

### Profile & Bet History
- View all your active (pending) bets
- Full bet history with **won / lost / refunded** status badges

### API Keys *(bonus)*
- Generate a personal API key (`pm_...`) from your profile page
- Use it as a `Bearer` token to authenticate API requests programmatically

---

## API Overview

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/register` | — | Create account |
| POST | `/api/auth/login` | — | Login, returns JWT |
| GET | `/api/auth/me` | JWT | Current user info |
| GET | `/api/markets` | — | List markets (filterable, sortable, paginated) |
| GET | `/api/markets/:id` | — | Market detail with outcomes and bets |
| POST | `/api/markets` | JWT | Create a new market |
| POST | `/api/markets/:id/bets` | JWT | Place a bet |
| GET | `/api/users/me/bets` | JWT | Your bet history |
| POST | `/api/users/me/api-key` | JWT | Generate API key |
| GET | `/api/leaderboard` | — | Public leaderboard |
| POST | `/api/admin/markets/:id/resolve` | Admin | Resolve market |
| POST | `/api/admin/markets/:id/archive` | Admin | Archive market |

Authentication: `Authorization: Bearer <token>` header (JWT or `pm_` API key).

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Runtime | Bun |
| Backend framework | Elysia |
| ORM | Drizzle ORM |
| Database | SQLite (`bun:sqlite`) |
| Frontend framework | React 19 + TanStack Start |
| Routing | TanStack Router (file-based) |
| Styling | Tailwind CSS 4 + shadcn/ui |

---

## Database Reset

To wipe the database and restore all demo data from scratch:

```bash
cd server
bun run db:reset
```
