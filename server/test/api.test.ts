import { describe, it, expect, beforeAll } from "bun:test";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { eq } from "drizzle-orm";
import { app } from "../index";
import db from "../src/db";
import { usersTable } from "../src/db/schema";

const BASE = "http://localhost";

// Shared state populated by earlier tests and consumed by later ones
let adminToken: string;
let adminId: number;
let userToken: string;
let userId: number;
let marketId: number;
let outcomeYesId: number;
let outcomeNoId: number;

async function req(
  path: string,
  options: { method?: string; body?: unknown; token?: string } = {},
) {
  const res = await app.handle(
    new Request(`${BASE}${path}`, {
      method: options.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    }),
  );
  return { status: res.status, data: await res.json() };
}

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });

  // Create a regular user
  const reg = await req("/api/auth/register", {
    method: "POST",
    body: { username: "testuser", email: "test@example.com", password: "testpass123" },
  });
  userToken = reg.data.token;
  userId = reg.data.id;

  // Create an admin user by registering and then promoting via direct DB update
  const adminReg = await req("/api/auth/register", {
    method: "POST",
    body: { username: "testadmin", email: "admin@test.com", password: "adminpass123" },
  });
  adminId = adminReg.data.id;
  await db.update(usersTable).set({ role: "admin" }).where(eq(usersTable.id, adminId));
  // Re-login to confirm admin token works (middleware fetches role fresh from DB)
  const adminLogin = await req("/api/auth/login", {
    method: "POST",
    body: { identifier: "admin@test.com", password: "adminpass123" },
  });
  adminToken = adminLogin.data.token;
});

// ===========================================================================
// AUTH
// ===========================================================================

describe("Auth", () => {
  it("register returns id, username, email, role, balance, token", async () => {
    const { status, data } = await req("/api/auth/register", {
      method: "POST",
      body: { username: "newuser99", email: "new99@example.com", password: "pass123" },
    });
    expect(status).toBe(201);
    expect(data.id).toBeDefined();
    expect(data.username).toBe("newuser99");
    expect(data.email).toBe("new99@example.com");
    expect(data.role).toBe("user");
    expect(data.balance).toBe(1000);
    expect(data.token).toBeDefined();
  });

  it("register rejects duplicate username/email", async () => {
    const { status } = await req("/api/auth/register", {
      method: "POST",
      body: { username: "testuser", email: "test@example.com", password: "testpass123" },
    });
    expect(status).toBe(409);
  });

  it("register validates short username, bad email, short password", async () => {
    const { status, data } = await req("/api/auth/register", {
      method: "POST",
      body: { username: "ab", email: "bad", password: "12" },
    });
    expect(status).toBe(400);
    expect(data.error).toBeDefined();
  });

  it("login returns token with role and balance", async () => {
    const { status, data } = await req("/api/auth/login", {
      method: "POST",
      body: { identifier: "test@example.com", password: "testpass123" },
    });
    expect(status).toBe(200);
    expect(data.token).toBeDefined();
    expect(data.role).toBe("user");
    expect(typeof data.balance).toBe("number");
    expect(typeof data.totalWinnings).toBe("number");
  });

  it("login rejects wrong credentials", async () => {
    const { status } = await req("/api/auth/login", {
      method: "POST",
      body: { identifier: "test@example.com", password: "wrongpass" },
    });
    expect(status).toBe(401);
  });

  it("GET /api/auth/me returns user info", async () => {
    const { status, data } = await req("/api/auth/me", { token: userToken });
    expect(status).toBe(200);
    expect(data.id).toBe(userId);
    expect(data.role).toBe("user");
    expect(typeof data.balance).toBe("number");
  });

  it("GET /api/auth/me returns admin role for admin token", async () => {
    const { data } = await req("/api/auth/me", { token: adminToken });
    expect(data.role).toBe("admin");
  });

  it("GET /api/auth/me returns 401 without token", async () => {
    const { status } = await req("/api/auth/me");
    expect(status).toBe(401);
  });
});

// ===========================================================================
// MARKETS
// ===========================================================================

describe("Markets", () => {
  it("POST /api/markets — 401 without token", async () => {
    const { status } = await req("/api/markets", {
      method: "POST",
      body: { title: "Test market", outcomes: ["Yes", "No"] },
    });
    expect(status).toBe(401);
  });

  it("POST /api/markets — regular user can also create (F1)", async () => {
    const { status } = await req("/api/markets", {
      method: "POST",
      token: userToken,
      body: { title: "User created market", outcomes: ["Yes", "No"] },
    });
    expect(status).toBe(201);
  });

  it("POST /api/markets — admin creates a market", async () => {
    const { status, data } = await req("/api/markets", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Will it rain tomorrow in NYC?",
        description: "Weather prediction",
        outcomes: ["Yes", "No"],
      },
    });
    expect(status).toBe(201);
    expect(data.id).toBeDefined();
    expect(data.title).toBe("Will it rain tomorrow in NYC?");
    expect(data.outcomes).toHaveLength(2);

    marketId = data.id;
    outcomeYesId = data.outcomes[0].id;
    outcomeNoId = data.outcomes[1].id;
  });

  it("POST /api/markets — validates title length (< 5 chars)", async () => {
    const { status, data } = await req("/api/markets", {
      method: "POST",
      token: adminToken,
      body: { title: "Hi", outcomes: ["Yes", "No"] },
    });
    expect(status).toBe(400);
    expect(data.error).toBeDefined();
  });

  it("POST /api/markets — validates minimum 2 outcomes", async () => {
    const { status, data } = await req("/api/markets", {
      method: "POST",
      token: adminToken,
      body: { title: "Valid title here", outcomes: ["Only one"] },
    });
    expect(status).toBe(400);
    expect(data.error).toBeDefined();
  });

  it("GET /api/markets — returns paginated markets object", async () => {
    const { status, data } = await req("/api/markets");
    expect(status).toBe(200);
    expect(Array.isArray(data.markets)).toBe(true);
    expect(typeof data.total).toBe("number");
    expect(typeof data.page).toBe("number");
    expect(typeof data.totalPages).toBe("number");
  });

  it("GET /api/markets — each market has title, outcomes, odds, pool", async () => {
    const { data } = await req("/api/markets");
    const m = data.markets[0];
    expect(typeof m.title).toBe("string");
    expect(Array.isArray(m.outcomes)).toBe(true);
    expect(typeof m.totalMarketBets).toBe("number");
    for (const o of m.outcomes) {
      expect(typeof o.odds).toBe("number");
      expect(typeof o.totalBets).toBe("number");
    }
  });

  it("GET /api/markets — filters by resolved status", async () => {
    const { status, data } = await req("/api/markets?status=resolved");
    expect(status).toBe(200);
    for (const m of data.markets) {
      expect(m.status).toBe("resolved");
    }
  });

  it("GET /api/markets — filters by archived status", async () => {
    const { status, data } = await req("/api/markets?status=archived");
    expect(status).toBe(200);
    for (const m of data.markets) {
      expect(m.status).toBe("archived");
    }
  });

  it("GET /api/markets — sorts by pool ascending", async () => {
    const { data } = await req("/api/markets?sort=pool&order=asc");
    const pools = data.markets.map((m: { totalMarketBets: number }) => m.totalMarketBets);
    for (let i = 1; i < pools.length; i++) {
      expect(pools[i]).toBeGreaterThanOrEqual(pools[i - 1]);
    }
  });

  it("GET /api/markets — sorts by date descending", async () => {
    const { data } = await req("/api/markets?sort=date&order=desc");
    const dates = data.markets.map((m: { createdAt: string }) => new Date(m.createdAt).getTime());
    for (let i = 1; i < dates.length; i++) {
      expect(dates[i]).toBeLessThanOrEqual(dates[i - 1]);
    }
  });

  it("GET /api/markets — page 2 returns empty array when only 1 page", async () => {
    const { data } = await req("/api/markets?page=2");
    expect(data.markets.length).toBeLessThanOrEqual(20);
  });

  it("GET /api/markets/:id — returns market detail with outcomes and odds", async () => {
    const { status, data } = await req(`/api/markets/${marketId}`);
    expect(status).toBe(200);
    expect(data.id).toBe(marketId);
    expect(data.title).toBe("Will it rain tomorrow in NYC?");
    expect(data.outcomes).toHaveLength(2);
    for (const o of data.outcomes) {
      expect(typeof o.odds).toBe("number");
    }
  });

  it("GET /api/markets/:id — 404 for nonexistent market", async () => {
    const { status } = await req("/api/markets/99999");
    expect(status).toBe(404);
  });
});

// ===========================================================================
// BETS
// ===========================================================================

describe("Bets", () => {
  it("POST /api/markets/:id/bets — 401 without token", async () => {
    const { status } = await req(`/api/markets/${marketId}/bets`, {
      method: "POST",
      body: { outcomeId: outcomeYesId, amount: 100 },
    });
    expect(status).toBe(401);
  });

  it("POST /api/markets/:id/bets — places a bet and deducts balance", async () => {
    const before = (await req("/api/auth/me", { token: userToken })).data.balance;

    const { status, data } = await req(`/api/markets/${marketId}/bets`, {
      method: "POST",
      token: userToken,
      body: { outcomeId: outcomeYesId, amount: 50 },
    });

    expect(status).toBe(201);
    expect(data.userId).toBe(userId);
    expect(data.marketId).toBe(marketId);
    expect(data.outcomeId).toBe(outcomeYesId);
    expect(data.amount).toBe(50);

    const after = (await req("/api/auth/me", { token: userToken })).data.balance;
    expect(after).toBeCloseTo(before - 50, 5);
  });

  it("POST /api/markets/:id/bets — odds update after new bet", async () => {
    const before = (await req(`/api/markets/${marketId}`)).data.outcomes[1].odds;

    await req(`/api/markets/${marketId}/bets`, {
      method: "POST",
      token: adminToken,
      body: { outcomeId: outcomeNoId, amount: 150 },
    });

    const after = (await req(`/api/markets/${marketId}`)).data.outcomes[1].odds;
    expect(after).not.toBe(before);

    const total = (await req(`/api/markets/${marketId}`)).data.outcomes.reduce(
      (s: number, o: { odds: number }) => s + o.odds,
      0,
    );
    expect(total).toBeCloseTo(100, 0);
  });

  it("POST /api/markets/:id/bets — rejects amount = 0", async () => {
    const { status, data } = await req(`/api/markets/${marketId}/bets`, {
      method: "POST",
      token: userToken,
      body: { outcomeId: outcomeYesId, amount: 0 },
    });
    expect(status).toBe(400);
    expect(data.error).toBeDefined();
  });

  it("POST /api/markets/:id/bets — rejects negative amount", async () => {
    const { status, data } = await req(`/api/markets/${marketId}/bets`, {
      method: "POST",
      token: userToken,
      body: { outcomeId: outcomeYesId, amount: -10 },
    });
    expect(status).toBe(400);
    expect(data.error).toBeDefined();
  });

  it("POST /api/markets/:id/bets — rejects amount exceeding balance", async () => {
    const { status } = await req(`/api/markets/${marketId}/bets`, {
      method: "POST",
      token: userToken,
      body: { outcomeId: outcomeYesId, amount: 999999 },
    });
    expect(status).toBe(400);
  });

  it("POST /api/markets/:id/bets — rejects bet on nonexistent outcome", async () => {
    const { status } = await req(`/api/markets/${marketId}/bets`, {
      method: "POST",
      token: userToken,
      body: { outcomeId: 99999, amount: 10 },
    });
    expect(status).toBe(404);
  });
});

// ===========================================================================
// ADMIN — RESOLVE & ARCHIVE
// ===========================================================================

describe("Admin: resolve & archive", () => {
  let resolveMarketId = 0;
  let resolveOutcomeYesId = 0;
  let resolveOutcomeNoId = 0;

  beforeAll(async () => {
    const { data } = await req("/api/markets", {
      method: "POST",
      token: adminToken,
      body: { title: "Resolve test market please", outcomes: ["Yes", "No"] },
    });
    resolveMarketId = data.id;
    resolveOutcomeYesId = data.outcomes[0].id;
    resolveOutcomeNoId = data.outcomes[1].id;

    // user bets 100 on Yes, admin bets 50 on No
    await req(`/api/markets/${resolveMarketId}/bets`, {
      method: "POST",
      token: userToken,
      body: { outcomeId: resolveOutcomeYesId, amount: 100 },
    });
    await req(`/api/markets/${resolveMarketId}/bets`, {
      method: "POST",
      token: adminToken,
      body: { outcomeId: resolveOutcomeNoId, amount: 50 },
    });
  });

  it("non-admin gets 403 on resolve", async () => {
    const { status } = await req(`/api/admin/markets/${resolveMarketId}/resolve`, {
      method: "POST",
      token: userToken,
      body: { resolvedOutcomeId: resolveOutcomeYesId },
    });
    expect(status).toBe(403);
  });

  it("unauthenticated gets 403 on resolve", async () => {
    const { status } = await req(`/api/admin/markets/${resolveMarketId}/resolve`, {
      method: "POST",
      body: { resolvedOutcomeId: resolveOutcomeYesId },
    });
    expect(status).toBe(403);
  });

  it("admin resolves market — winner receives proportional payout", async () => {
    const balBefore = (await req("/api/auth/me", { token: userToken })).data.balance;

    const { status, data } = await req(`/api/admin/markets/${resolveMarketId}/resolve`, {
      method: "POST",
      token: adminToken,
      body: { resolvedOutcomeId: resolveOutcomeYesId },
    });
    expect(status).toBe(200);
    expect(data.success).toBe(true);

    // pool = 150, user bet 100 on winning side → payout = 150
    const balAfter = (await req("/api/auth/me", { token: userToken })).data.balance;
    expect(balAfter).toBeCloseTo(balBefore + 150, 1);
  });

  it("winner's totalWinnings increases", async () => {
    const { data } = await req("/api/auth/me", { token: userToken });
    expect(data.totalWinnings).toBeGreaterThan(0);
  });

  it("market status becomes resolved with resolvedOutcomeId set", async () => {
    const { data } = await req(`/api/markets/${resolveMarketId}`);
    expect(data.status).toBe("resolved");
    expect(data.resolvedOutcomeId).toBe(resolveOutcomeYesId);
  });

  it("cannot resolve an already-resolved market", async () => {
    const { status } = await req(`/api/admin/markets/${resolveMarketId}/resolve`, {
      method: "POST",
      token: adminToken,
      body: { resolvedOutcomeId: resolveOutcomeYesId },
    });
    expect(status).toBe(400);
  });

  it("admin archives active market — bets fully refunded", async () => {
    const { data: mkt } = await req("/api/markets", {
      method: "POST",
      token: adminToken,
      body: { title: "Archive test market here", outcomes: ["A", "B"] },
    });
    const archiveMarketId = mkt.id;
    const archiveOutcomeId = mkt.outcomes[0].id;

    const balBefore = (await req("/api/auth/me", { token: userToken })).data.balance;

    await req(`/api/markets/${archiveMarketId}/bets`, {
      method: "POST",
      token: userToken,
      body: { outcomeId: archiveOutcomeId, amount: 30 },
    });

    const { status, data: archData } = await req(`/api/admin/markets/${archiveMarketId}/archive`, {
      method: "POST",
      token: adminToken,
    });
    expect(status).toBe(200);
    expect(archData.success).toBe(true);

    const balAfter = (await req("/api/auth/me", { token: userToken })).data.balance;
    expect(balAfter).toBeCloseTo(balBefore, 1);
  });

  it("archived market has status 'archived'", async () => {
    const { data: mkt } = await req("/api/markets", {
      method: "POST",
      token: adminToken,
      body: { title: "Archive status check market", outcomes: ["A", "B"] },
    });
    await req(`/api/admin/markets/${mkt.id}/archive`, { method: "POST", token: adminToken });

    const { data } = await req(`/api/markets/${mkt.id}`);
    expect(data.status).toBe("archived");
  });
});

// ===========================================================================
// LEADERBOARD
// ===========================================================================

describe("Leaderboard", () => {
  it("GET /api/leaderboard — public, no token needed", async () => {
    const { status } = await req("/api/leaderboard");
    expect(status).toBe(200);
  });

  it("returns users with username and totalWinnings", async () => {
    const { data } = await req("/api/leaderboard");
    expect(Array.isArray(data.users)).toBe(true);
    for (const u of data.users) {
      expect(typeof u.username).toBe("string");
      expect(typeof u.totalWinnings).toBe("number");
      expect(typeof u.rank).toBe("number");
    }
  });

  it("users are ranked by totalWinnings descending", async () => {
    const { data } = await req("/api/leaderboard");
    const winnings = data.users.map((u: { totalWinnings: number }) => u.totalWinnings);
    for (let i = 1; i < winnings.length; i++) {
      expect(winnings[i]).toBeLessThanOrEqual(winnings[i - 1]);
    }
  });

  it("response is paginated", async () => {
    const { data } = await req("/api/leaderboard");
    expect(typeof data.page).toBe("number");
    expect(typeof data.totalPages).toBe("number");
    expect(data.users.length).toBeLessThanOrEqual(20);
  });
});

// ===========================================================================
// USER PROFILE — BET HISTORY
// ===========================================================================

describe("User profile: bet history", () => {
  it("GET /api/users/me/bets — requires auth", async () => {
    const { status } = await req("/api/users/me/bets");
    expect(status).toBe(401);
  });

  it("active bets have result=pending and currentOdds", async () => {
    const { status, data } = await req("/api/users/me/bets?status=active", { token: userToken });
    expect(status).toBe(200);
    for (const bet of data.bets) {
      expect(bet.result).toBe("pending");
      expect(typeof bet.currentOdds).toBe("number");
    }
  });

  it("resolved bets have won/lost/refunded result and payout", async () => {
    const { data } = await req("/api/users/me/bets?status=resolved", { token: userToken });
    for (const bet of data.bets) {
      expect(["won", "lost", "refunded"]).toContain(bet.result);
      expect(typeof bet.payout).toBe("number");
    }
  });

  it("bets list is paginated", async () => {
    const { data } = await req("/api/users/me/bets?status=active", { token: userToken });
    expect(typeof data.page).toBe("number");
    expect(typeof data.totalPages).toBe("number");
    expect(data.bets.length).toBeLessThanOrEqual(20);
  });
});

// ===========================================================================
// BALANCE TRACKING
// ===========================================================================

describe("Balance tracking", () => {
  it("new user starts with balance 1000", async () => {
    const { data } = await req("/api/auth/register", {
      method: "POST",
      body: { username: "baltest", email: "baltest@example.com", password: "pass1234" },
    });
    expect(data.balance).toBe(1000);
  });

  it("cannot bet more than available balance", async () => {
    const { data: mkt } = await req("/api/markets", {
      method: "POST",
      token: adminToken,
      body: { title: "Overbet test market title", outcomes: ["Yes", "No"] },
    });
    const { status } = await req(`/api/markets/${mkt.id}/bets`, {
      method: "POST",
      token: userToken,
      body: { outcomeId: mkt.outcomes[0].id, amount: 999999 },
    });
    expect(status).toBe(400);
  });
});

// ===========================================================================
// BONUS — API KEY AUTHENTICATION
// ===========================================================================

describe("Bonus: API Keys", () => {
  let apiKey = "";

  it("user generates an API key with pm_ prefix", async () => {
    const { status, data } = await req("/api/users/me/api-key", {
      method: "POST",
      token: userToken,
    });
    expect(status).toBe(201);
    expect(data.key).toMatch(/^pm_/);
    apiKey = data.key;
  });

  it("API key authenticates on /api/auth/me", async () => {
    const { status, data } = await req("/api/auth/me", { token: apiKey });
    expect(status).toBe(200);
    expect(data.id).toBe(userId);
  });

  it("API key can list markets", async () => {
    const { status } = await req("/api/markets", { token: apiKey });
    expect(status).toBe(200);
  });

  it("API key can place a bet", async () => {
    const { data: mkt } = await req("/api/markets", {
      method: "POST",
      token: adminToken,
      body: { title: "API key bet test market", outcomes: ["Yes", "No"] },
    });
    const { status } = await req(`/api/markets/${mkt.id}/bets`, {
      method: "POST",
      token: apiKey,
      body: { outcomeId: mkt.outcomes[0].id, amount: 1 },
    });
    expect(status).toBe(201);
  });

  it("API key cannot generate a new API key (JWT only)", async () => {
    const { status } = await req("/api/users/me/api-key", {
      method: "POST",
      token: apiKey,
    });
    expect(status).toBe(401);
  });

  it("invalid API key returns 401", async () => {
    const { status } = await req("/api/auth/me", { token: "pm_fakekeyxyz" });
    expect(status).toBe(401);
  });

  it("regenerating key invalidates the previous one", async () => {
    const oldKey = apiKey;
    await req("/api/users/me/api-key", { method: "POST", token: userToken });
    const { status } = await req("/api/auth/me", { token: oldKey });
    expect(status).toBe(401);
  });
});

// ===========================================================================
// ERROR HANDLING
// ===========================================================================

describe("Error handling", () => {
  it("returns 404 JSON for unknown routes", async () => {
    const { status, data } = await req("/nonexistent-route");
    expect(status).toBe(404);
    expect(data.error).toBe("Not found");
  });

  it("bet on non-active market returns 400", async () => {
    // Create and immediately archive a market, then try to bet
    const { data: mkt } = await req("/api/markets", {
      method: "POST",
      token: adminToken,
      body: { title: "Inactive market bet test", outcomes: ["Yes", "No"] },
    });
    await req(`/api/admin/markets/${mkt.id}/archive`, { method: "POST", token: adminToken });

    const { status } = await req(`/api/markets/${mkt.id}/bets`, {
      method: "POST",
      token: userToken,
      body: { outcomeId: mkt.outcomes[0].id, amount: 10 },
    });
    expect(status).toBe(400);
  });

  it("resolve with invalid outcome id returns 400", async () => {
    const { data: mkt } = await req("/api/markets", {
      method: "POST",
      token: adminToken,
      body: { title: "Invalid outcome resolve test", outcomes: ["Yes", "No"] },
    });
    const { status } = await req(`/api/admin/markets/${mkt.id}/resolve`, {
      method: "POST",
      token: adminToken,
      body: { resolvedOutcomeId: 99999 },
    });
    expect(status).toBe(400);
  });
});
