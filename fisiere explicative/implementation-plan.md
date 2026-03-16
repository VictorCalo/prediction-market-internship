# Prediction Markets — Implementation Plan

> **Author:** Victor
> **Created:** 2026-03-10 | **Revised:** 2026-03-11
> **Companion docs:** [architecture.md](./architecture.md) | [ui-design.md](./ui-design.md) | [test-plan.md](./test-plan.md)

---

## Principii de organizare

Planul este structurat în **10 faze independente**. Fiecare fază:
- Produce ceva **concret și funcțional** — nu cod parțial
- Are un **Phase Gate** cu teste specifice din `test-plan.md`
- **Nu se avansează** la faza următoare dacă gate-ul nu trece complet

```
FAZA 1 → FAZA 2 → FAZA 3 → FAZA 4 → FAZA 5
 Setup    Auth    Markets  Betting   Admin

FAZA 6 → FAZA 7 → FAZA 8 → FAZA 9 → FAZA 10
Profile  Leader  Real-time  Seed    Submission
+ Odds   board   + Polish   +Bonus
```

**Timp total estimat: 20–28 ore** *(redus față de plan original — Fazele 1–3 parțial gata)*

---

## Note importante de implementare (revizuite față de planul inițial)

> Aceste note înlocuiesc regulile din `prompt.txt` vechi. Citește-le înainte de orice cod.

1. **Structura reală a proiectului**: `server/` (backend) și `client/` (frontend) — NU `backend/`/`frontend/`
2. **Autentificare**: JWT Bearer token stocat în `localStorage` — NU cookie sessions. Nu există tabel `sessions` și nu se instalează `@elysiajs/cookie`.
3. **Frontend routing**: TanStack Router cu file-based routing (`createFileRoute`). `routeTree.gen.ts` este **auto-generat** — nu se editează manual. Orice pagină nouă = fișier nou în `client/src/routes/`.
4. **Frontend state**: `useState`/`useEffect` + `api.ts` (consistent cu codul starter). Polling = `setInterval` în `useEffect`.
5. **Elysia builder pattern**: `.use()` returnează instanță nouă; toate rutele se înlănțuie ÎNAINTE de `.listen()`.
6. **Schema DB existentă** folosește: `usersTable`, `marketsTable`, `marketOutcomesTable`, `betsTable`. Outcome title = `title` (nu `label`). Market resolved outcome = `resolvedOutcomeId` (nu `winningOutcomeId`). Nu există coloana `pool` pe outcomes — odds se calculează din bets.
7. **Migrări**: folderul este `server/drizzle/` (generat de `bun run db:generate`).
8. **Porturi**: backend pe `4001`, frontend pe `3000`.
9. **Drizzle imports**: `from 'drizzle-orm/bun-sqlite'` — NU `from 'drizzle-orm/better-sqlite3'`.
10. **shadcn components**: se adaugă cu `bunx shadcn add <component>` din folderul `client/`.

---

## FAZA 1 — Fundație (Copiere Starter + Extensie Schemă)
**Timp estimat: 1–1.5 ore**
**Produce:** Proiect inițializat din starter, schemă extinsă cu câmpurile necesare, migrări funcționale.

---

### 1.1 — Copierea starter-ului

Copiază tot conținutul din `fisiere ajutatoare/` în rădăcina proiectului:

```
server/          ← copiat din fisiere ajutatoare/server/
client/          ← copiat din fisiere ajutatoare/client/
docker-compose.yml
QUICK_START.md
submission/
```

Structura finală a proiectului:
```
prediction-markets/   (sau direct pe Desktop)
├── server/
├── client/
├── submission/
├── docker-compose.yml
└── (documentele de planificare .md)
```

---

### 1.2 — Configurare environment

Crează `server/.env` (copiind din `server/.env.example`):
```
DB_FILE_NAME=database.sqlite
JWT_SECRET=<string-random-min-32-chars>
PORT=4001
```

Crează `client/.env` (dacă nu există):
```
VITE_API_URL=http://localhost:4001
```

---

### 1.3 — Extensie schemă DB

Schema existentă în `server/src/db/schema.ts` are 4 tabele. Trebuie extinsă cu câmpuri pentru features noi.

**Actualizează `server/src/db/schema.ts`** — adaugă câmpurile lipsă:

```ts
// users — adaugă după passwordHash:
role: text("role", { enum: ["user", "admin"] }).notNull().default("user"),
balance: real("balance").notNull().default(1000),
totalWinnings: real("total_winnings").notNull().default(0),

// markets — schimbă enum-ul status-ului:
status: text("status", { enum: ["active", "resolved", "archived"] })
  .notNull()
  .default("active"),

// bets — adaugă după amount:
payout: real("payout"),  // null = pending, 0 = lost, >0 = won/refunded

// Tabel nou — api_keys (pentru bonus):
export const apiKeysTable = sqliteTable(
  "api_keys",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => usersTable.id),
    key: text("key").notNull().unique(),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => ({
    userIdIdx: index("api_keys_user_id_idx").on(table.userId),
    keyIdx: uniqueIndex("api_keys_key_idx").on(table.key),
  }),
);

// Adaugă în relații — usersRelations:
apiKeys: many(apiKeysTable),

// Adaugă relație nouă:
export const apiKeysRelations = relations(apiKeysTable, ({ one }) => ({
  user: one(usersTable, {
    fields: [apiKeysTable.userId],
    references: [usersTable.id],
  }),
}));
```

---

### 1.4 — Generare și rulare migrări

```bash
cd server

# Instalează dependențe dacă nu sunt instalate
bun install

# Generează fișierele de migrare din schema actualizată
bun run db:generate

# Aplică migrările (creează tabelele în database.sqlite)
bun run db:migrate
```

Migrările se salvează în `server/drizzle/` — nu în `src/db/migrations/`.

---

### 1.5 — Instalare dependențe frontend

```bash
cd client
bun install
```

---

### ✅ PHASE GATE 1

```bash
# 1. Backend pornește fără erori
cd server && bun run dev
# Expected: "🚀 Server running at http://0.0.0.0:4001"

# 2. Health-check implicit — server răspunde
curl http://localhost:4001/api/markets
# Expected: [] sau array de markets

# 3. Frontend pornește fără erori
cd client && bun run dev
# Expected: Vite dev server pe http://localhost:3000

# 4. Schema extinsă corect
# Verifică că server/drizzle/ conține fișiere .sql generate
```

**Nu avansa la Faza 2 dacă oricare din aceste verificări eșuează.**

---

## FAZA 2 — Autentificare (Extindere)
**Timp estimat: 2–3 ore**
**Produce:** Register + Login returnează `balance` și `role`. Endpoint `/me` funcțional. Frontend afișează balanța utilizatorului.

> **Ce există deja:** `POST /api/auth/register`, `POST /api/auth/login` funcționează cu JWT. `auth-context.tsx` gestionează starea din localStorage. Paginile Login și Register sunt complet implementate.
>
> **Ce lipsește:** câmpurile `balance`/`role`/`totalWinnings` în răspunsuri, endpoint `/me`, admin check middleware.

---

### 2.1 — Actualizare handler register/login

În `server/src/api/handlers.ts`, actualizează `handleRegister` și `handleLogin` să returneze `balance` și `role`:

```ts
// handleRegister — înlocuiește return-ul final:
set.status = 201;
return {
  id: newUser[0].id,
  username: newUser[0].username,
  email: newUser[0].email,
  role: newUser[0].role,
  balance: newUser[0].balance,
  totalWinnings: newUser[0].totalWinnings,
  token,
};

// handleLogin — la fel, adaugă role, balance, totalWinnings în return
```

---

### 2.2 — Endpoint GET /api/auth/me

Adaugă în `server/src/api/auth.routes.ts` un handler pentru `/me`:

```ts
// În authRoutes, după .post("/login", ...):
.use(authMiddleware)
.get("/me",
  ({ user, set }) => {
    if (!user) {
      set.status = 401;
      return { error: "Unauthorized" };
    }
    return {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      balance: user.balance,
      totalWinnings: user.totalWinnings,
    };
  }
)
```

> **Notă:** `authMiddleware` face `derive` pe `user` din JWT-ul din header. Rutele protejate care accesează `user` trebuie să aibă `.use(authMiddleware)` înaintea lor în lanț.

---

### 2.3 — Middleware admin

Crează `server/src/middleware/admin.middleware.ts`:

```ts
import { Elysia } from "elysia";
import { authMiddleware } from "./auth.middleware";

export const adminMiddleware = new Elysia({ name: "admin-middleware" })
  .use(authMiddleware)
  .derive(({ user, set }) => {
    if (!user || user.role !== "admin") {
      set.status = 403;
      return { error: "Forbidden" };
    }
    return {};
  })
  .as("plugin");
```

> Notă: `adminMiddleware` se va folosi în Faza 5 pentru rutele admin.

---

### 2.4 — Actualizare types frontend

Actualizează `client/src/lib/api.ts` — extinde interfața `User`:

```ts
export interface User {
  id: number;
  username: string;
  email: string;
  role: "user" | "admin";
  balance: number;
  totalWinnings: number;
  token: string;
}
```

Adaugă metoda `me()` în `ApiClient`:

```ts
async me(): Promise<Omit<User, "token">> {
  return this.request("/api/auth/me");
}
```

---

### 2.5 — Polling balanță în Navbar

Deoarece nu folosim TanStack Query, polling-ul pentru balanță se face cu `setInterval` în `auth-context.tsx` sau într-un component `Navbar` dedicat.

Adaugă `Navbar` în `client/src/components/navbar.tsx`:

```tsx
import { useAuth } from "@/lib/auth-context";
import { useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";

export function Navbar() {
  const { user, logout, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [balance, setBalance] = useState(user?.balance ?? 0);

  // Polling balanță la 5s — doar când logat
  useEffect(() => {
    if (!isAuthenticated) return;
    const interval = setInterval(async () => {
      try {
        const fresh = await api.me();
        setBalance(fresh.balance);
      } catch {
        // Dacă /me returnează 401, utilizatorul e delogat
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [isAuthenticated]);

  // Sincronizează când user-ul din context se schimbă
  useEffect(() => {
    setBalance(user?.balance ?? 0);
  }, [user?.balance]);

  if (!isAuthenticated) return null;

  return (
    <nav className="border-b bg-white px-4 py-3 flex items-center justify-between">
      <div className="flex items-center gap-6">
        <Link to="/" className="font-bold text-lg">PredictMarket</Link>
        <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">Dashboard</Link>
        <Link to="/leaderboard" className="text-sm text-muted-foreground hover:text-foreground">Leaderboard</Link>
        <Link to="/profile" className="text-sm text-muted-foreground hover:text-foreground">Profile</Link>
      </div>
      <div className="flex items-center gap-4">
        <span className="text-sm font-medium">${balance.toFixed(2)}</span>
        <span className="text-sm text-muted-foreground">{user?.username}</span>
        <Button variant="outline" size="sm" onClick={() => navigate({ to: "/auth/logout" })}>
          Logout
        </Button>
      </div>
    </nav>
  );
}
```

Adaugă `<Navbar />` în `client/src/routes/__root.tsx`, în `RootDocument`, deasupra `{children}`.

---

### 2.6 — Actualizare __root.tsx cu Navbar

```tsx
// În RootDocument, înlocuiește body-ul cu:
<body>
  <AuthProvider>
    <Navbar />
    {children}
    {/* devtools... */}
  </AuthProvider>
  <Scripts />
</body>
```

> Import: `import { Navbar } from "@/components/navbar";`

---

### ✅ PHASE GATE 2

| Test | Verificare |
|---|---|
| T1.1 | Register user nou → redirect la `/` cu balanță $1000 afișată în Navbar |
| T1.2 | Register cu email existent → eroare 409, mesaj clar |
| T1.3 | Validare client (username scurt, parolă scurtă) → blocat |
| T1.4 | Login cu userul creat → redirect la `/`, balanță corectă |
| T1.5 | Login cu parolă greșită → eroare "Invalid email or password" |
| T1.7 | Logout → redirect `/auth/login`, localStorage șters |
| T1.8 | Accesare `/` fără login → pagina publică (sau redirect la login) |
| T1.9 | Închide tab, redeschide → încă logat (token în localStorage) |

**Verificare backend directă:**
```bash
# Register
curl -X POST http://localhost:4001/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username":"testuser","email":"test@test.com","password":"test123"}'
# Expected: {"id":...,"username":"testuser","role":"user","balance":1000,"token":"..."}

# /me cu token
curl http://localhost:4001/api/auth/me \
  -H "Authorization: Bearer <token>"
# Expected: {"id":...,"username":"testuser","role":"user","balance":1000,...}
```

**Nu avansa la Faza 3 dacă oricare test eșuează.**

---

## FAZA 3 — Piețe (Extindere Backend + Frontend)
**Timp estimat: 2–3 ore**
**Produce:** Dashboard cu filtrare (active/resolved/archived), sortare, paginare. MarketCard cu admin butoane stubs.

> **Ce există deja:** `GET /api/markets?status=`, `POST /api/markets`, `GET /api/markets/:id`. Dashboard, MarketDetail, CreateMarket pages funcționale de bază.
>
> **Ce lipsește:** paginare, sortare (`sort`, `order`), status `archived`, count participanți, admin butoane, polling.

---

### 3.1 — Extindere GET /api/markets

Actualizează `handleListMarkets` în `server/src/api/handlers.ts`:

```ts
export async function handleListMarkets({
  query,
}: {
  query: { status?: string; sort?: string; order?: string; page?: string };
}) {
  const statusFilter = query.status || "active";
  const sort = query.sort || "date";       // 'date' | 'pool' | 'participants'
  const order = query.order || "desc";     // 'asc' | 'desc'
  const page = Math.max(1, parseInt(query.page || "1"));
  const limit = 20;
  const offset = (page - 1) * limit;

  // Validare status
  const validStatuses = ["active", "resolved", "archived"];
  const safeStatus = validStatuses.includes(statusFilter) ? statusFilter : "active";

  const markets = await db.query.marketsTable.findMany({
    where: eq(marketsTable.status, safeStatus),
    with: {
      creator: { columns: { username: true } },
      outcomes: { orderBy: (outcomes, { asc }) => asc(outcomes.position) },
      bets: { columns: { userId: true, amount: true, outcomeId: true } },
    },
  });

  // Enrich cu odds, totalPool, participants
  const enriched = markets.map((market) => {
    const totalPool = market.bets.reduce((sum, b) => sum + b.amount, 0);
    const participants = new Set(market.bets.map((b) => b.userId)).size;

    return {
      id: market.id,
      title: market.title,
      description: market.description,
      status: market.status,
      createdAt: market.createdAt,
      creator: market.creator?.username,
      resolvedOutcomeId: market.resolvedOutcomeId,
      outcomes: market.outcomes.map((outcome) => {
        const outcomeBets = market.bets
          .filter((b) => b.outcomeId === outcome.id)
          .reduce((sum, b) => sum + b.amount, 0);
        return {
          id: outcome.id,
          title: outcome.title,
          odds: totalPool > 0 ? Number(((outcomeBets / totalPool) * 100).toFixed(2)) : 0,
          totalBets: outcomeBets,
        };
      }),
      totalMarketBets: totalPool,
      participants,
    };
  });

  // Sortare
  enriched.sort((a, b) => {
    let diff = 0;
    if (sort === "pool") diff = a.totalMarketBets - b.totalMarketBets;
    else if (sort === "participants") diff = a.participants - b.participants;
    else diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    return order === "asc" ? diff : -diff;
  });

  const total = enriched.length;
  const paginated = enriched.slice(offset, offset + limit);

  return {
    markets: paginated,
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
}
```

Actualizează schema rutei în `server/src/api/markets.routes.ts` — extinde query params:
```ts
query: t.Object({
  status: t.Optional(t.String()),
  sort: t.Optional(t.String()),
  order: t.Optional(t.String()),
  page: t.Optional(t.String()),
}),
```

---

### 3.2 — Actualizare GET /api/markets/:id

Actualizează `handleGetMarket` să includă și `participants` și `resolvedOutcomeId`:

```ts
// Adaugă în return:
participants: new Set(allBets.map((b: any) => b.userId)).size,
resolvedOutcomeId: market.resolvedOutcomeId,
```

---

### 3.3 — Actualizare types + API client frontend

Actualizează `client/src/lib/api.ts`:

```ts
export interface Market {
  id: number;
  title: string;
  description?: string;
  status: "active" | "resolved" | "archived";
  createdAt: string;
  creator?: string;
  resolvedOutcomeId?: number | null;
  outcomes: MarketOutcome[];
  totalMarketBets: number;
  participants: number;
}

export interface PaginatedMarkets {
  markets: Market[];
  total: number;
  page: number;
  totalPages: number;
}
```

Actualizează `listMarkets`:
```ts
async listMarkets(params: {
  status?: string;
  sort?: string;
  order?: string;
  page?: number;
}): Promise<PaginatedMarkets> {
  const qs = new URLSearchParams(
    Object.entries(params)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, String(v)])
  ).toString();
  return this.request(`/api/markets?${qs}`);
}
```

---

### 3.4 — Actualizare Dashboard

Actualizează `client/src/routes/index.tsx` cu sortare, paginare și polling:

```tsx
const [status, setStatus] = useState<"active" | "resolved" | "archived">("active");
const [sort, setSort] = useState("date");
const [page, setPage] = useState(1);
const [data, setData] = useState<PaginatedMarkets | null>(null);
const [isLoading, setIsLoading] = useState(true);

const loadMarkets = async () => {
  try {
    const result = await api.listMarkets({ status, sort, page });
    setData(result);
  } catch (err) {
    setError(err instanceof Error ? err.message : "Failed to load markets");
  } finally {
    setIsLoading(false);
  }
};

useEffect(() => {
  setIsLoading(true);
  loadMarkets();
}, [status, sort, page]);

// Polling la 5s
useEffect(() => {
  const interval = setInterval(loadMarkets, 5000);
  return () => clearInterval(interval);
}, [status, sort, page]);
```

Adaugă în UI:
- Sort dropdown: `<select>` cu opțiunile Date/Pool/Participants
- Tabs pentru Active/Resolved/Archived (la click, resetează `page` la 1)
- Componenta `<Pagination>` la baza listei

---

### 3.5 — Componentă Pagination

Crează `client/src/components/pagination.tsx`:

```tsx
interface PaginationProps {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

export function Pagination({ page, totalPages, onPageChange }: PaginationProps) {
  return (
    <div className="flex items-center justify-center gap-4 mt-6">
      <Button
        variant="outline"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        ← Previous
      </Button>
      <span className="text-sm text-muted-foreground">
        Page {page} of {totalPages}
      </span>
      <Button
        variant="outline"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
      >
        Next →
      </Button>
    </div>
  );
}
```

---

### 3.6 — Actualizare MarketDetail cu polling

Actualizează `client/src/routes/markets/$id.tsx` — adaugă polling:

```tsx
// Înlocuiește useEffect de load cu:
useEffect(() => {
  loadMarket();
  const interval = setInterval(loadMarket, 5000);
  return () => clearInterval(interval);
}, [marketId]);
```

---

### 3.7 — MarketCard cu admin stub-uri

Actualizează `client/src/components/market-card.tsx` — adaugă props pentru admin:

```tsx
interface MarketCardProps {
  market: Market;
  currentUser?: User | null;
  onAdminAction?: () => void;  // callback pentru refresh după acțiune admin
}
```

Adaugă la finalul card-ului, condițional:
```tsx
{currentUser?.role === "admin" && market.status === "active" && (
  <div className="flex gap-2 mt-2">
    <Button variant="outline" size="sm" onClick={() => {/* TODO Faza 5 */}}>
      Resolve
    </Button>
    <Button variant="outline" size="sm" onClick={() => {/* TODO Faza 5 */}}>
      Archive
    </Button>
  </div>
)}
```

Transmite `currentUser` din Dashboard (`{ user }` din `useAuth()`).

---

### ✅ PHASE GATE 3

| Test | Verificare |
|---|---|
| T2.1 | Dashboard afișează carduri cu date reale (creează manual dacă seed nu există) |
| T2.2 | Filtrare tabs Active/Resolved/Archived funcționează |
| T2.3 | Sorting (date/pool/participants) reordonează corect |
| T2.4 | Pagination apare când există 21+ piețe (testează cu seed din Faza 8) |
| T2.6 | Buton "Create Market" → navighează la `/markets/new` |
| T2.7 | Empty state când nu există piețe în tab |
| T3.1 | Creare piață cu 3 outcomes → apare pe dashboard |
| T3.3 | Max 6 outcomes — al 7-lea nu se poate adăuga |
| T4.1 | Market Detail se încarcă cu titlu, badge, odds |
| T4.2 | Procentele sunt matematic corecte |

**Verificare API:**
```bash
curl "http://localhost:4001/api/markets?status=active&sort=pool&page=1"
# Expected: { markets: [...], total: N, page: 1, totalPages: N }
```

**Nu avansa la Faza 4 dacă oricare test eșuează.**

---

## FAZA 4 — Pariuri (Extindere)
**Timp estimat: 1.5–2 ore**
**Produce:** Utilizator nu poate paria mai mult decât balanța. Balanța scade la pariu. Odds se actualizează în timp real.

> **Ce există deja:** `POST /api/markets/:id/bets` funcțional, BetForm pe Market Detail.
>
> **Ce lipsește:** verificarea balanței pe server, scăderea balanței, afișarea balanței în BetForm.

---

### 4.1 — Extindere handlePlaceBet cu balance

Actualizează `handlePlaceBet` în `server/src/api/handlers.ts`:

```ts
// Adaugă după verificarea outcome-ului, înainte de INSERT:

// Verifică balanța
if (user.balance < amount) {
  set.status = 400;
  return { errors: [{ field: "amount", message: "Insufficient balance" }] };
}

// Actualizează bet INSERT să includă și UPDATE pe users:
// Folosește o tranzacție pentru atomicitate:
import db from "../db";
import { Database } from "bun:sqlite";

// SQLite bun:sqlite transaction via Drizzle:
const result = db.transaction(() => {
  // INSERT bet
  const bet = db.insert(betsTable).values({
    userId: user.id,
    marketId,
    outcomeId,
    amount: Number(amount),
  }).returning().get();  // .get() pentru sync în transaction

  // Scade balanța
  db.update(usersTable)
    .set({ balance: sql`balance - ${amount}` })
    .where(eq(usersTable.id, user.id))
    .run();

  return bet;
})();
```

> **Notă:** `drizzle-orm/bun-sqlite` suportă tranzacții sync via `.transaction()`. Folosește `sql` tag din `drizzle-orm` pentru expresii SQL raw: `import { sql } from "drizzle-orm"`.

---

### 4.2 — Actualizare BetForm cu balanță

Actualizează `client/src/routes/markets/$id.tsx` — afișează balanța și validează:

```tsx
// Ia balanța din auth context
const { user } = useAuth();

// În BetForm, sub input-ul de amount:
<p className="text-xs text-muted-foreground">
  Your balance: ${user?.balance?.toFixed(2) ?? "0.00"}
</p>

// Validare client înainte de submit:
if (parseFloat(betAmount) > (user?.balance ?? 0)) {
  setError("Insufficient balance");
  return;
}
```

---

### 4.3 — Refresh balanță după pariu

După plasarea cu succes a unui pariu, reîncarcă datele utilizatorului:

```tsx
// În handlePlaceBet după succes:
try {
  await api.placeBet(...);
  // Refresh market
  const updated = await api.getMarket(marketId);
  setMarket(updated);
  // Refresh user (pentru balanță)
  const freshUser = await api.me();
  login({ ...user!, ...freshUser });  // actualizează auth context
  setBetAmount("");
} catch (err) { ... }
```

---

### ✅ PHASE GATE 4

| Test | Verificare |
|---|---|
| T5.1 | Plasare pariu → balanță scade, odds bars se actualizează |
| T5.2 | Pariu > balanță → eroare "Insufficient balance", fără API call |
| T5.3 | Amount = 0 → eroare client-side |
| T5.4 | Niciun outcome selectat → eroare client-side |
| T5.5 | Formular pariu ascuns pe piață resolved/archived |
| T5.6 | Real-time: pariu plasat în Tab 2 → odds update în Tab 1 în 5s |
| T13.1 | Conservare balanță: balance = B - X exact |

**Verificare matematică odds:**
```
Înainte: Yes totalBets=$400, No totalBets=$600, total=$1000
Plasează $100 pe Yes
După: Yes=$500, No=$600, total=$1100
Yes%: 500/1100 = 45.45% (corect)
```

**Nu avansa la Faza 5 dacă oricare test eșuează.**

---

## FAZA 5 — Administrare (Resolve + Archive)
**Timp estimat: 3–4 ore**
**Produce:** Admin poate rezolva și arhiva piețe. Câștigătorii primesc plăți proporționale. Balanțele se actualizează.

---

### 5.1 — Rute admin backend

Crează `server/src/api/admin.routes.ts`:

```ts
import { Elysia, t } from "elysia";
import { authMiddleware } from "../middleware/auth.middleware";
import { handleResolveMarket, handleArchiveMarket } from "./handlers";

export const adminRoutes = new Elysia({ prefix: "/api/admin" })
  .use(authMiddleware)
  .guard(
    {
      beforeHandle({ user, set }) {
        if (!user || user.role !== "admin") {
          set.status = 403;
          return { error: "Forbidden" };
        }
      },
    },
    (app) =>
      app
        .post("/markets/:id/resolve", handleResolveMarket, {
          params: t.Object({ id: t.Numeric() }),
          body: t.Object({ resolvedOutcomeId: t.Number() }),
        })
        .post("/markets/:id/archive", handleArchiveMarket, {
          params: t.Object({ id: t.Numeric() }),
        }),
  );
```

---

### 5.2 — Handlere resolve + archive

Adaugă în `server/src/api/handlers.ts`:

**handleResolveMarket:**
```ts
export async function handleResolveMarket({ params, body, set, user }) {
  const marketId = params.id;
  const { resolvedOutcomeId } = body;

  const market = await db.query.marketsTable.findFirst({
    where: eq(marketsTable.id, marketId),
    with: { bets: true },
  });

  if (!market) { set.status = 404; return { error: "Market not found" }; }
  if (market.status !== "active") { set.status = 400; return { error: "Market is not active" }; }

  const outcome = await db.query.marketOutcomesTable.findFirst({
    where: and(
      eq(marketOutcomesTable.id, resolvedOutcomeId),
      eq(marketOutcomesTable.marketId, marketId)
    ),
  });
  if (!outcome) { set.status = 400; return { error: "Invalid outcome for this market" }; }

  // Tranzacție: resolve + distribuire plăți
  // 1. Calculează totalPool și winningPool
  const totalPool = market.bets.reduce((sum, b) => sum + b.amount, 0);
  const winningBets = market.bets.filter((b) => b.outcomeId === resolvedOutcomeId);
  const winningPool = winningBets.reduce((sum, b) => sum + b.amount, 0);

  // 2. UPDATE market status
  await db.update(marketsTable)
    .set({ status: "resolved", resolvedOutcomeId })
    .where(eq(marketsTable.id, marketId));

  // 3. Distribuie plăți
  if (winningPool === 0) {
    // Caz limită: niciun pariu pe outcome câștigător → refund complet
    for (const bet of market.bets) {
      await db.update(betsTable)
        .set({ payout: bet.amount })
        .where(eq(betsTable.id, bet.id));
      await db.update(usersTable)
        .set({
          balance: sql`balance + ${bet.amount}`,
        })
        .where(eq(usersTable.id, bet.userId));
    }
  } else {
    // Distribuie proporțional câștigătorilor
    for (const bet of winningBets) {
      const payout = (bet.amount / winningPool) * totalPool;
      await db.update(betsTable)
        .set({ payout })
        .where(eq(betsTable.id, bet.id));
      await db.update(usersTable)
        .set({
          balance: sql`balance + ${payout}`,
          totalWinnings: sql`total_winnings + ${payout}`,
        })
        .where(eq(usersTable.id, bet.userId));
    }
    // Losing bets: payout = 0
    const losingBets = market.bets.filter((b) => b.outcomeId !== resolvedOutcomeId);
    for (const bet of losingBets) {
      await db.update(betsTable)
        .set({ payout: 0 })
        .where(eq(betsTable.id, bet.id));
    }
  }

  return { success: true };
}
```

**handleArchiveMarket:**
```ts
export async function handleArchiveMarket({ params, set }) {
  const marketId = params.id;

  const market = await db.query.marketsTable.findFirst({
    where: eq(marketsTable.id, marketId),
    with: { bets: { where: (bets, { isNull }) => isNull(bets.payout) } },
  });

  if (!market) { set.status = 404; return { error: "Market not found" }; }
  if (market.status !== "active") { set.status = 400; return { error: "Market is not active" }; }

  await db.update(marketsTable)
    .set({ status: "archived" })
    .where(eq(marketsTable.id, marketId));

  // Refund complet pentru toate pariurile pending
  for (const bet of market.bets) {
    await db.update(betsTable)
      .set({ payout: bet.amount })
      .where(eq(betsTable.id, bet.id));
    await db.update(usersTable)
      .set({ balance: sql`balance + ${bet.amount}` })
      .where(eq(usersTable.id, bet.userId));
  }

  return { success: true };
}
```

---

### 5.3 — Înregistrare adminRoutes în index.ts

Actualizează `server/index.ts`:

```ts
import { adminRoutes } from "./src/api/admin.routes";

export const app = new Elysia()
  .use(cors({ ... }))
  .use(jwtPlugin)
  .onError(...)
  .use(authRoutes)
  .use(marketRoutes)
  .use(adminRoutes);   // ← adăugat în Faza 5
```

---

### 5.4 — API calls admin frontend

Adaugă în `ApiClient` din `client/src/lib/api.ts`:

```ts
async resolveMarket(marketId: number, resolvedOutcomeId: number): Promise<{ success: boolean }> {
  return this.request(`/api/admin/markets/${marketId}/resolve`, {
    method: "POST",
    body: JSON.stringify({ resolvedOutcomeId }),
  });
}

async archiveMarket(marketId: number): Promise<{ success: boolean }> {
  return this.request(`/api/admin/markets/${marketId}/archive`, {
    method: "POST",
  });
}
```

---

### 5.5 — Dialog confirmare

Adaugă `bunx shadcn add alert-dialog` dacă nu există deja în `client/src/components/ui/`.

Crează `client/src/components/confirm-dialog.tsx`:

```tsx
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  onConfirm: () => void;
  onCancel: () => void;
  children?: React.ReactNode;  // conținut custom (ex: selector outcome)
}

export function ConfirmDialog({ open, title, description, onConfirm, onCancel, children }: ConfirmDialogProps) {
  return (
    <AlertDialog open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onCancel}>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Confirm</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
```

---

### 5.6 — Integrare admin în MarketCard

Actualizează `client/src/components/market-card.tsx` — înlocuiește stub-urile din Faza 3:

```tsx
// State local
const [showResolveDialog, setShowResolveDialog] = useState(false);
const [showArchiveDialog, setShowArchiveDialog] = useState(false);
const [selectedWinnerId, setSelectedWinnerId] = useState<number | null>(null);
const [isProcessing, setIsProcessing] = useState(false);

const handleResolve = async () => {
  if (!selectedWinnerId) return;
  setIsProcessing(true);
  try {
    await api.resolveMarket(market.id, selectedWinnerId);
    onAdminAction?.();
    setShowResolveDialog(false);
  } catch (err) { /* afișează eroare */ }
  finally { setIsProcessing(false); }
};

const handleArchive = async () => {
  setIsProcessing(true);
  try {
    await api.archiveMarket(market.id);
    onAdminAction?.();
    setShowArchiveDialog(false);
  } catch (err) { /* afișează eroare */ }
  finally { setIsProcessing(false); }
};
```

Dialog Resolve conține radio buttons pentru fiecare outcome din market.

---

### 5.7 — Seed minimal pentru testare admin

Adaugă un script rapid de seed pentru Faza 5 în `server/src/db/seed.ts` — extinde cu un user admin:

```ts
// Adaugă în lista USERS:
{ username: "admin", email: "admin@example.com", password: "admin123", role: "admin" as const }
```

Actualizează funcția de creare useri să seteze și `role`.

Rulează: `bun run db:reset`

---

### ✅ PHASE GATE 5

| Test | Verificare |
|---|---|
| T6.1 | Admin vede Resolve+Archive; user normal nu vede |
| T6.2 | Dialog confirmare apare; Cancel nu execută acțiunea |
| T6.3 | Resolve: câștigătorul primește plată corectă; balanță update |
| T6.5 | Niciun pariu pe outcome câștigător → toți sunt refundați |
| T6.6 | Archive: toți pariorii primesc refund complet |
| T6.7 | Piață deja rezolvată: nu are butoane Resolve/Archive |
| T6.8 | Non-admin apelează `/api/admin/...` → 403 Forbidden |
| T13.2 | Conservare bani: SUM(balance) identic înainte și după resolve |

**Conservare bani:**
```
ÎNAINTE: SUM(users.balance) = T
Admin rezolvă piața
DUPĂ: SUM(users.balance) = T  ← trebuie să fie identic
```

**Nu avansa la Faza 6 dacă oricare test eșuează.**

---

## FAZA 6 — Profil Utilizator + Leaderboard
**Timp estimat: 2–3 ore**
**Produce:** Pagina `/profile` cu pariuri active și istorice paginate. Leaderboard funcțional la `/leaderboard`.

---

### 6.1 — Rute backend noi

Crează `server/src/api/users.routes.ts`:

```ts
import { Elysia, t } from "elysia";
import { authMiddleware } from "../middleware/auth.middleware";
import { handleGetMyBets, handleGetLeaderboard } from "./handlers";

export const usersRoutes = new Elysia({ prefix: "/api" })
  .use(authMiddleware)
  .get("/leaderboard", handleGetLeaderboard, {
    query: t.Object({ page: t.Optional(t.String()) }),
  })
  .guard(
    {
      beforeHandle({ user, set }) {
        if (!user) { set.status = 401; return { error: "Unauthorized" }; }
      },
    },
    (app) =>
      app.get("/users/me/bets", handleGetMyBets, {
        query: t.Object({
          status: t.Optional(t.String()),
          page: t.Optional(t.String()),
        }),
      }),
  );
```

---

### 6.2 — Handler GET /api/users/me/bets

Adaugă în `server/src/api/handlers.ts`:

```ts
export async function handleGetMyBets({ query, user }) {
  const status = query.status || "active";  // 'active' | 'resolved'
  const page = Math.max(1, parseInt(query.page || "1"));
  const limit = 20;
  const offset = (page - 1) * limit;

  const allBets = await db.query.betsTable.findMany({
    where: eq(betsTable.userId, user.id),
    with: {
      market: { columns: { id: true, title: true, status: true, resolvedOutcomeId: true } },
      outcome: { columns: { id: true, title: true } },
    },
    orderBy: (bets, { desc }) => desc(bets.createdAt),
  });

  // Filtrare
  const filtered = allBets.filter((bet) => {
    if (status === "active") return bet.payout === null && bet.market.status === "active";
    return bet.payout !== null;  // resolved = orice bet cu payout setat
  });

  // Calculează currentOdds pentru active bets
  const enriched = await Promise.all(
    filtered.map(async (bet) => {
      let currentOdds = null;
      if (bet.payout === null) {
        // Calculează odds curente pentru outcome-ul pariat
        const marketBets = await db.query.betsTable.findMany({
          where: eq(betsTable.marketId, bet.marketId),
        });
        const totalPool = marketBets.reduce((sum, b) => sum + b.amount, 0);
        const outcomePool = marketBets
          .filter((b) => b.outcomeId === bet.outcomeId)
          .reduce((sum, b) => sum + b.amount, 0);
        currentOdds = totalPool > 0 ? Number(((outcomePool / totalPool) * 100).toFixed(2)) : 0;
      }

      // Derivă result
      let result: "pending" | "won" | "lost" | "refunded" = "pending";
      if (bet.payout !== null) {
        if (bet.market.status === "archived") result = "refunded";
        else if (bet.payout > 0) result = "won";
        else result = "lost";
      }

      return {
        id: bet.id,
        marketId: bet.marketId,
        marketTitle: bet.market.title,
        marketStatus: bet.market.status,
        outcomeId: bet.outcomeId,
        outcomeTitle: bet.outcome.title,
        amount: bet.amount,
        payout: bet.payout,
        currentOdds,
        result,
        createdAt: bet.createdAt,
      };
    })
  );

  const total = enriched.length;
  return {
    bets: enriched.slice(offset, offset + limit),
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
}
```

---

### 6.3 — Handler GET /api/leaderboard

Adaugă în `server/src/api/handlers.ts`:

```ts
export async function handleGetLeaderboard({ query }) {
  const page = Math.max(1, parseInt(query.page || "1"));
  const limit = 20;
  const offset = (page - 1) * limit;

  const users = await db.query.usersTable.findMany({
    columns: { id: true, username: true, totalWinnings: true },
    orderBy: (users, { desc }) => desc(users.totalWinnings),
  });

  const total = users.length;
  return {
    users: users.slice(offset, offset + limit).map((u, i) => ({
      rank: offset + i + 1,
      id: u.id,
      username: u.username,
      totalWinnings: u.totalWinnings,
    })),
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
}
```

---

### 6.4 — Înregistrare usersRoutes

Actualizează `server/index.ts`:

```ts
import { usersRoutes } from "./src/api/users.routes";

export const app = new Elysia()
  ...
  .use(adminRoutes)
  .use(usersRoutes);   // ← adăugat în Faza 6
```

---

### 6.5 — Actualizare API client frontend

Adaugă în `client/src/lib/api.ts`:

```ts
// Tipuri noi
export interface BetRecord {
  id: number;
  marketId: number;
  marketTitle: string;
  marketStatus: string;
  outcomeId: number;
  outcomeTitle: string;
  amount: number;
  payout: number | null;
  currentOdds: number | null;
  result: "pending" | "won" | "lost" | "refunded";
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  id: number;
  username: string;
  totalWinnings: number;
}

// Metode noi în ApiClient:
async getMyBets(params: { status?: string; page?: number }) {
  const qs = new URLSearchParams(
    Object.entries(params)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, String(v)])
  ).toString();
  return this.request(`/api/users/me/bets?${qs}`);
}

async getLeaderboard(page?: number) {
  return this.request(`/api/leaderboard?page=${page ?? 1}`);
}
```

---

### 6.6 — Pagina Profile

Crează `client/src/routes/profile.tsx`:

```tsx
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
// ...

function ProfilePage() {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [activeBets, setActiveBets] = useState(null);
  const [resolvedBets, setResolvedBets] = useState(null);
  const [activePage, setActivePage] = useState(1);
  const [resolvedPage, setResolvedPage] = useState(1);

  if (!isAuthenticated) {
    navigate({ to: "/auth/login" });
    return null;
  }

  // Load active bets cu polling
  useEffect(() => {
    const load = () => api.getMyBets({ status: "active", page: activePage }).then(setActiveBets);
    load();
    const interval = setInterval(load, 5000);
    return () => clearInterval(interval);
  }, [activePage]);

  // Load resolved bets fără polling
  useEffect(() => {
    api.getMyBets({ status: "resolved", page: resolvedPage }).then(setResolvedBets);
  }, [resolvedPage]);

  // ... render cu două tabele separate
}

export const Route = createFileRoute("/profile")({
  component: ProfilePage,
});
```

**Header:** `@{username} · Balance: ${balance} · Total Winnings: ${totalWinnings}`

**Tabel Active Bets:** Market Title | Outcome | Amount | Current Odds | Badge (pending)
**Tabel Resolved Bets:** Market Title | Outcome | Amount | Payout | Badge (won/lost/refunded)

**Badge-uri:**
- `pending` → galben
- `won` → verde
- `lost` → roșu
- `refunded` → gri

Adaugă **paginare independentă** pentru fiecare tabel.

---

### 6.7 — Pagina Leaderboard

Crează `client/src/routes/leaderboard.tsx`:

```tsx
import { createFileRoute } from "@tanstack/react-router";
// ...

function LeaderboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);

  useEffect(() => {
    api.getLeaderboard(page).then(setData);
  }, [page]);

  // Tabel: Rank | Username | Total Winnings
  // Rândul utilizatorului curent: bg highlighted
  // Rank 1/2/3: 🥇 🥈 🥉
}

export const Route = createFileRoute("/leaderboard")({
  component: LeaderboardPage,
});
```

---

### ✅ PHASE GATE 6

| Test | Verificare |
|---|---|
| T7.1 | Profil: header corect (username, balance, total winnings) |
| T7.2 | Active bets: odds se actualizează în 5s |
| T7.3 | Resolved bets: badge Won verde, Lost roșu, Refunded gri |
| T7.4 | Paginare independentă pentru Active și Resolved |
| T8.1 | Leaderboard ordonat descendent după totalWinnings |
| T8.2 | Rândul utilizatorului curent evidențiat |
| T8.3 | Leaderboard actualizat după rezolvarea unei piețe |
| T8.4 | Leaderboard accesibil fără login |

**Nu avansa la Faza 7 dacă oricare test eșuează.**

---

## FAZA 7 — Real-Time, Polish & Responsive
**Timp estimat: 2–3 ore**
**Produce:** Aplicația finisată: loading states, error states, empty states, responsive.

---

### 7.1 — Audit loading states

Fiecare pagină cu date trebuie să afișeze loading **doar la primul load**, nu la poll-urile ulterioare:

```tsx
// CORECT
const [isLoading, setIsLoading] = useState(true);  // true doar la mount
const [data, setData] = useState(null);

const loadData = async (showLoading = false) => {
  if (showLoading) setIsLoading(true);
  const result = await api.getData();
  setData(result);
  setIsLoading(false);
};

useEffect(() => {
  loadData(true);  // la mount: arată loading
  const interval = setInterval(() => loadData(false), 5000);  // poll: fără loading
  return () => clearInterval(interval);
}, []);

if (isLoading) return <LoadingSpinner />;
```

---

### 7.2 — Audit error states

Fiecare pagină trebuie să afișeze un mesaj prietenos la eroare API:

```tsx
const [error, setError] = useState<string | null>(null);

// În catch block:
setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");

// În render:
{error && (
  <div className="rounded-md bg-destructive/10 border border-destructive/20 px-4 py-3 text-sm text-destructive">
    {error}
  </div>
)}
```

Nicio pagină nu arată ecran alb sau text `[object Object]`.

---

### 7.3 — Audit empty states

| Locație | Mesaj |
|---|---|
| Dashboard — fără piețe | "No markets yet. Be the first to create one!" + buton Create Market |
| Profile — fără active bets | "You have no active bets yet." |
| Profile — fără resolved bets | "No resolved bets yet." |
| Leaderboard | "No winners yet." |

---

### 7.4 — Audit 401 în API client

În `client/src/lib/api.ts`, în funcția `request`, adaugă redirect la login pentru 401:

```ts
if (response.status === 401) {
  // Șterge din localStorage
  localStorage.removeItem("auth_token");
  localStorage.removeItem("auth_user");
  // Redirect la login
  if (typeof window !== "undefined") {
    window.location.href = "/auth/login";
  }
  throw new Error("Session expired");
}
```

---

### 7.5 — Audit responsive

Testează la 375px, 768px, 1024px:

| Element | 375px | 768px | 1024px |
|---|---|---|---|
| Dashboard grid | 1 coloană | 2 coloane | 3 coloane |
| MarketDetail panels | Stacked | Stacked | Side by side |
| Tabelele din Profile | Scroll orizontal | Normal | Normal |
| Navbar | Funcțional (hamburger sau compact) | Full links | Full links |

Folosește clasele Tailwind responsive standard: `grid-cols-1 md:grid-cols-2 lg:grid-cols-3`.

---

### 7.6 — Verificare real-time complet

```
Tab 1 (alice) — Dashboard activ
Tab 2 (bob)   — Market Detail pentru aceeași piață
```

1. Bob plasează pariu în Tab 2 → în max 5s, Tab 1 arată odds noi
2. Admin rezolvă piața → în max 5s, Tab 1 badge-ul devine "Resolved"
3. Alice verifică Profile → pariurile se actualizează fără refresh

---

### ✅ PHASE GATE 7

| Test | Verificare |
|---|---|
| T9.1 | Loading state la primul load; poll NU arată spinner |
| T9.2 | Backend oprit: mesaj eroare prietenos, niciun crash |
| T9.3 | Responsive la 375px, 768px, 1024px |
| T9.4 | Toate empty states sunt prietenoase |
| T9.5 | Navbar balance se actualizează după pariu (5s) |
| T9.6 | Confirmation dialogs apar pentru Resolve și Archive |
| T2.5 | Real-time: odds update în Tab 2 când Tab 1 plasează pariu |

**Nu avansa la Faza 8 dacă oricare test eșuează.**

---

## FAZA 8 — Seed Data + README
**Timp estimat: 1.5–2 ore**
**Produce:** Date demo realiste. README complet și verificat.

---

### 8.1 — Seed script complet

Actualizează `server/src/db/seed.ts` cu date demo bogate:

**Utilizatori:**
```
admin:  role='admin', balance=1000, totalWinnings=0
alice:  role='user',  balance calculat din bets, totalWinnings din câștiguri
bob:    role='user',  balance calculat, totalWinnings
carol:  role='user',  balance calculat, totalWinnings
```

**Piețe active (3):** cu bets existente pentru odds nenule.
**Piețe resolved (2):** cu outcome câștigător setat, balanțe actualizate.
**Piețe archived (1):** cu refund-uri procesate.

**Calcul balance:**
```
Start: 1000
- fiecare bet: balance -= bet.amount
+ fiecare payout (resolved/archived): balance += payout
```

Afișează la final:
```
Seed complete!
admin / admin123   (admin)
alice / alice123   balance: $XXX  winnings: $XXX
bob   / bob123     balance: $XXX  winnings: $XXX
carol / carol123   balance: $XXX  winnings: $XXX
```

---

### 8.2 — README

Actualizează `server/README.md` și crează `submission/README.md`:

```markdown
# Prediction Markets

## Prerequisites
- Bun >= 1.1 (https://bun.sh)

## Quick Start

### Backend
cd server
bun install
cp .env.example .env    # setează JWT_SECRET
bun run db:migrate
bun run db:reset        # seed cu date demo
bun run dev             # pornește pe :4001

### Frontend (terminal separat)
cd client
bun install
bun run dev             # pornește pe :3000

Deschide http://localhost:3000

## Demo accounts (după seed)
admin / admin123  — poate resolve și archive markets
alice / alice123  — user cu istoric de pariuri
bob   / bob123    — user obișnuit
carol / carol123  — user obișnuit

## Docker (alternativ)
docker compose up --build
# Frontend: http://localhost:3000
# Backend:  http://localhost:4001
```

---

### ✅ PHASE GATE 8

| Test | Verificare |
|---|---|
| T10.1 | Setup from scratch: `bun install && bun run db:migrate && bun run db:reset && bun run dev` fără erori |
| T10.2 | Conturi demo alice/bob/carol/admin funcționează |
| T10.3 | Dashboard: 3+ piețe active cu odds bars nenule |
| T10.4 | Tab Resolved: 2 piețe cu outcome câștigător evidențiat |
| T10.5 | Tab Archived: 1 piață; profil arată badge "Refunded" |
| T10.6 | Leaderboard: cel puțin un user cu winnings > 0 |
| T10.7 | Pașii din README funcționează exact ca scriși |

**Nu avansa la Faza 9 dacă oricare verificare eșuează.**

---

## FAZA 9 — Bonus: API Keys
**Timp estimat: 1–2 ore**

> **Gate condition:** Faza 9 se începe **doar dacă Fazele 1–8 sunt complet funcționale** și mai sunt cel puțin 5 zile până la deadline.

---

### 9.1 — Ruta generare API key backend

Adaugă în `server/src/api/users.routes.ts`:

```ts
.guard(
  { beforeHandle({ user, set }) { if (!user) { set.status = 401; return { error: "Unauthorized" }; } } },
  (app) => app
    .get("/users/me/bets", handleGetMyBets, { ... })
    .post("/users/me/api-key", handleGenerateApiKey)
)
```

Handler în `handlers.ts`:
```ts
export async function handleGenerateApiKey({ user, set }) {
  // Generează cheie unică
  const key = `pm_${crypto.randomUUID().replace(/-/g, "")}`;

  // Șterge cheia veche (dacă există)
  await db.delete(apiKeysTable).where(eq(apiKeysTable.userId, user.id));

  // Inserează cheia nouă
  await db.insert(apiKeysTable).values({ userId: user.id, key });

  set.status = 201;
  return { key };  // afișat O SINGURĂ DATĂ
}
```

---

### 9.2 — Extindere auth middleware pentru API keys

Actualizează `server/src/middleware/auth.middleware.ts`:

```ts
export const authMiddleware = new Elysia({ name: "auth-middleware" })
  .derive(async ({ headers, jwt }) => {
    const authHeader = headers["authorization"];
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return { user: null };
    }

    const token = authHeader.substring(7);

    // 1. Încearcă JWT (sesiune browser)
    const payload = await jwt.verify(token);
    if (payload) {
      const user = await getUserById(payload.userId);
      return { user };
    }

    // 2. Încearcă API key (acces programatic)
    const apiKey = await db.query.apiKeysTable.findFirst({
      where: eq(apiKeysTable.key, token),
      with: { user: true },
    });
    if (apiKey?.user) return { user: apiKey.user };

    return { user: null };
  })
  .as("plugin");
```

---

### 9.3 — Secțiune API Key în Profile

Adaugă în `client/src/routes/profile.tsx`:

```tsx
const [apiKey, setApiKey] = useState<string | null>(null);
const [isGenerating, setIsGenerating] = useState(false);

const handleGenerateKey = async () => {
  setIsGenerating(true);
  try {
    const result = await api.generateApiKey();
    setApiKey(result.key);  // afișat o singură dată
  } catch (err) { /* error */ }
  finally { setIsGenerating(false); }
};

// În render:
<div className="border rounded-lg p-4 mt-6">
  <h3 className="font-semibold mb-2">API Access</h3>
  {apiKey ? (
    <div className="space-y-2">
      <code className="block bg-muted p-2 rounded text-sm break-all">{apiKey}</code>
      <p className="text-xs text-amber-600">Store this key safely — it won't be shown again.</p>
      <Button variant="outline" size="sm" onClick={handleGenerateKey}>Regenerate</Button>
    </div>
  ) : (
    <div>
      <p className="text-sm text-muted-foreground mb-2">No API key generated yet.</p>
      <Button size="sm" onClick={handleGenerateKey} disabled={isGenerating}>
        {isGenerating ? "Generating..." : "Generate API Key"}
      </Button>
    </div>
  )}
</div>
```

Adaugă în `ApiClient`:
```ts
async generateApiKey(): Promise<{ key: string }> {
  return this.request("/api/users/me/api-key", { method: "POST" });
}
```

---

### ✅ PHASE GATE 9

| Test | Verificare |
|---|---|
| T11.1 | Generare API key din Profile → se afișează o singură dată |
| T11.2 | `curl -H "Authorization: Bearer pm_xxx" http://localhost:4001/api/markets` → 200 |
| T11.3 | `curl -X POST ... -H "Bearer pm_xxx"` place bet → 201 |
| T11.4 | Cheie invalidă → 401 |
| T11.5 | Regenerare: cheia veche devine invalidă imediat |
| T11.6 | `POST /api/users/me/api-key` cu API key Bearer → 401 (nu se poate genera key cu key) |

---

## FAZA 10 — Integritate Finală + Submission
**Timp estimat: 2–3 ore**

---

### 10.1 — Rulează checklist-ul complet de regresie

Execută **toate** testele din `test-plan.md` **Section 14** (Regression Checklist).

---

### 10.2 — Verificare integritate baza de date

```bash
cd server && bun run -e "
import { Database } from 'bun:sqlite';
const db = new Database('database.sqlite');

const negBalances = db.query('SELECT * FROM users WHERE balance < 0').all();
console.log('Negative balances:', negBalances);  // trebuie: []

const orphanBets = db.query(\`
  SELECT b.id FROM bets b
  LEFT JOIN markets m ON b.market_id = m.id
  WHERE m.id IS NULL
\`).all();
console.log('Orphan bets:', orphanBets);  // trebuie: []
"
```

---

### 10.3 — Curățare cod

- [ ] Elimină `console.log` de debug
- [ ] Elimină cod comentat și fișiere neutilizate
- [ ] Niciun tip `any` evitabil în TypeScript
- [ ] Toate rutele returnează erori structurate `{ error: "..." }`

---

### 10.4 — Demo video / screenshots

Salvează în `submission/`:
1. Login / Register
2. Dashboard cu piețe active și odds bars
3. Creare piață nouă
4. Plasare pariu — balanță scade
5. Odds bars actualizare real-time
6. Admin: Resolve piață → câștigătorul primește plată
7. Leaderboard actualizat
8. Profil — Active + Resolved bets cu badges
9. *(Bonus)* Generate API key + curl

---

### 10.5 — Write-up

Completează `submission/README.md` cu:
```markdown
## Design choices
- Bun + Elysia: [justificare]
- JWT localStorage: [justificare]
- TanStack Router: [justificare]
- Polling vs WebSockets: [justificare]
- Parimutuel odds model: [justificare]

## Challenges encountered
- [descrie provocări reale]
```

---

### 10.6 — Submission

Submit link repo la:
https://careers.vertistudio.com/jobs/ELu-MzIbsI93/junior-software-developer-internship-2026

---

### ✅ PHASE GATE 10 (Final)

| Verificare | Status |
|---|---|
| Toate testele din **Section 14** bifate | |
| **Section 13** (DB Integrity): zero anomalii | |
| Zero balanțe negative în DB | |
| `bun run db:reset && bun run dev` funcționează din zero | |
| Demo video/screenshots în `submission/` | |
| `submission/README.md` completat | |
| Repo link trimis pe platformă | |

---

## Rezumat

| Faza | Ce produce | Timp |
|---|---|---|
| **1** — Setup | Proiect copiat, schemă extinsă, migrări | 1–1.5 h |
| **2** — Auth | /me endpoint, balance/role, Navbar polling | 2–3 h |
| **3** — Markets | Pagination, sorting, archived, MarketCard admin stubs | 2–3 h |
| **4** — Betting | Balance check, deduct, refresh | 1.5–2 h |
| **5** — Admin | Resolve + Archive cu plăți corecte | 3–4 h |
| **6** — Profile + Leaderboard | Istoric pariuri, clasament | 2–3 h |
| **7** — Polish | Real-time, loading/error/empty, responsive | 2–3 h |
| **8** — Seed + README | Demo data, setup documentat | 1.5–2 h |
| **9** — API Keys *(bonus)* | Autentificare programatică | 1–2 h |
| **10** — Submission | Cod curat, demo, write-up, submit | 2–3 h |
| **Total** | | **20–28 h** |

---

> **Regulă de aur:** Nicio fază nu se consideră completă până când toate testele din Phase Gate-ul ei trec. Un feature parțial funcțional este mai rău decât un feature inexistent — lasă stub mai bine decât cu bug.
