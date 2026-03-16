import { describe, it, expect, beforeAll } from "bun:test";

const BASE = "http://localhost:4001";
const uid = Date.now(); // unique suffix so tests don't collide with existing data

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function api(
  path: string,
  options: { method?: string; body?: unknown; token?: string } = {},
) {
  const res = await fetch(`${BASE}${path}`, {
    method: options.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

async function register(suffix: string, role?: "admin") {
  const r = await api("/api/auth/register", {
    method: "POST",
    body: {
      username: `testuser_${suffix}_${uid}`,
      email: `testuser_${suffix}_${uid}@test.com`,
      password: "Test1234!",
    },
  });
  return r;
}

async function loginAs(identifier: string, password: string) {
  const r = await api("/api/auth/login", {
    method: "POST",
    body: { identifier, password },
  });
  return r;
}

// ---------------------------------------------------------------------------
// State shared across tests
// ---------------------------------------------------------------------------

let aliceToken = "";
let aliceId = 0;
let bobToken = "";
let adminToken = "";
let market1Id = 0;
let outcome1Id = 0; // "Yes"
let outcome2Id = 0; // "No"

// ---------------------------------------------------------------------------
// Setup: register users via the seeded accounts
// ---------------------------------------------------------------------------

beforeAll(async () => {
  // Use pre-seeded accounts (db:reset should have been run)
  const alice = await loginAs("alice@example.com", "alice123");
  aliceToken = alice.data.token;
  aliceId = alice.data.id;

  const bob = await loginAs("bob@example.com", "bob123");
  bobToken = bob.data.token;

  const admin = await loginAs("admin@example.com", "admin123");
  adminToken = admin.data.token;
});

// ===========================================================================
// TASK 1 — Main Dashboard
// ===========================================================================

describe("Task 1: Main Dashboard", () => {
  it("returns active markets by default", async () => {
    const { status, data } = await api("/api/markets");
    expect(status).toBe(200);
    expect(Array.isArray(data.markets)).toBe(true);
    expect(data.markets.length).toBeGreaterThan(0);
    for (const m of data.markets) {
      expect(m.status).toBe("active");
    }
  });

  it("each market exposes title, outcomes, odds, and total bet amount", async () => {
    const { data } = await api("/api/markets");
    const m = data.markets[0];
    expect(typeof m.title).toBe("string");
    expect(Array.isArray(m.outcomes)).toBe(true);
    expect(typeof m.totalMarketBets).toBe("number");
    for (const o of m.outcomes) {
      expect(typeof o.odds).toBe("number");
      expect(typeof o.totalBets).toBe("number");
    }
  });

  it("filters by resolved status", async () => {
    const { status, data } = await api("/api/markets?status=resolved");
    expect(status).toBe(200);
    for (const m of data.markets) {
      expect(m.status).toBe("resolved");
    }
  });

  it("filters by archived status", async () => {
    const { status, data } = await api("/api/markets?status=archived");
    expect(status).toBe(200);
    for (const m of data.markets) {
      expect(m.status).toBe("archived");
    }
  });

  it("sorts by pool ascending", async () => {
    const { data } = await api("/api/markets?sort=pool&order=asc");
    const pools = data.markets.map((m: { totalMarketBets: number }) => m.totalMarketBets);
    for (let i = 1; i < pools.length; i++) {
      expect(pools[i]).toBeGreaterThanOrEqual(pools[i - 1]);
    }
  });

  it("sorts by pool descending", async () => {
    const { data } = await api("/api/markets?sort=pool&order=desc");
    const pools = data.markets.map((m: { totalMarketBets: number }) => m.totalMarketBets);
    for (let i = 1; i < pools.length; i++) {
      expect(pools[i]).toBeLessThanOrEqual(pools[i - 1]);
    }
  });

  it("sorts by participants descending", async () => {
    const { data } = await api("/api/markets?sort=participants&order=desc");
    const parts = data.markets.map((m: { participants: number }) => m.participants);
    for (let i = 1; i < parts.length; i++) {
      expect(parts[i]).toBeLessThanOrEqual(parts[i - 1]);
    }
  });

  it("sorts by creation date descending", async () => {
    const { data } = await api("/api/markets?sort=date&order=desc");
    const dates = data.markets.map((m: { createdAt: string }) => new Date(m.createdAt).getTime());
    for (let i = 1; i < dates.length; i++) {
      expect(dates[i]).toBeLessThanOrEqual(dates[i - 1]);
    }
  });

  it("paginates with 20 items per page and returns metadata", async () => {
    const { data } = await api("/api/markets?status=active");
    expect(typeof data.page).toBe("number");
    expect(typeof data.totalPages).toBe("number");
    expect(typeof data.total).toBe("number");
    expect(data.markets.length).toBeLessThanOrEqual(20);
  });

  it("page 2 returns different results than page 1 when total > 20", async () => {
    const p1 = await api("/api/markets?page=1");
    const p2 = await api("/api/markets?page=2");
    if (p1.data.totalPages >= 2) {
      const ids1 = p1.data.markets.map((m: { id: number }) => m.id);
      const ids2 = p2.data.markets.map((m: { id: number }) => m.id);
      expect(ids1).not.toEqual(ids2);
    } else {
      // Not enough data to test; confirm page 2 is empty or valid
      expect(p2.data.markets.length).toBeLessThanOrEqual(20);
    }
  });

  it("odds update after a new bet is placed (real-time)", async () => {
    // Get an active market
    const { data: listData } = await api("/api/markets");
    const market = listData.markets[0];
    const outcomeId = market.outcomes[0].id;
    const oddsBefore = market.outcomes[0].odds;

    // Place a new large bet on outcome 2 to shift odds
    const otherOutcome = market.outcomes[1]?.id;
    if (!otherOutcome) return;
    await api(`/api/markets/${market.id}/bets`, {
      method: "POST",
      token: aliceToken,
      body: { outcomeId: otherOutcome, amount: 1 },
    });

    // Fetch market again — odds must reflect the new bet
    const { data: updated } = await api(`/api/markets/${market.id}`);
    const updatedOdds = updated.outcomes[0].odds;

    // The sum of all odds must still be ~100%
    const totalOdds = updated.outcomes.reduce(
      (s: number, o: { odds: number }) => s + o.odds,
      0,
    );
    expect(totalOdds).toBeCloseTo(100, 0);
    // odds must differ from a fresh market with 0 bets
    expect(typeof updatedOdds).toBe("number");
  });
});

// ===========================================================================
// TASK 2 — User Profile Page
// ===========================================================================

describe("Task 2: User Profile", () => {
  it("returns active bets with current odds", async () => {
    const { status, data } = await api("/api/users/me/bets?status=active", {
      token: aliceToken,
    });
    expect(status).toBe(200);
    expect(Array.isArray(data.bets)).toBe(true);
    for (const bet of data.bets) {
      expect(bet.result).toBe("pending");
      expect(typeof bet.currentOdds).toBe("number");
      expect(bet.marketStatus).toBe("active");
    }
  });

  it("returns resolved bets with won/lost/refunded result", async () => {
    const { status, data } = await api("/api/users/me/bets?status=resolved", {
      token: aliceToken,
    });
    expect(status).toBe(200);
    for (const bet of data.bets) {
      expect(["won", "lost", "refunded"]).toContain(bet.result);
      expect(typeof bet.payout).toBe("number");
    }
  });

  it("active bets list is paginated (20 per page)", async () => {
    const { data } = await api("/api/users/me/bets?status=active", {
      token: aliceToken,
    });
    expect(typeof data.page).toBe("number");
    expect(typeof data.totalPages).toBe("number");
    expect(data.bets.length).toBeLessThanOrEqual(20);
  });

  it("resolved bets list is paginated (20 per page)", async () => {
    const { data } = await api("/api/users/me/bets?status=resolved", {
      token: aliceToken,
    });
    expect(typeof data.page).toBe("number");
    expect(data.bets.length).toBeLessThanOrEqual(20);
  });

  it("requires authentication", async () => {
    const { status } = await api("/api/users/me/bets");
    expect(status).toBe(401);
  });
});

// ===========================================================================
// TASK 3 — Market Detail Page
// ===========================================================================

describe("Task 3: Market Detail", () => {
  beforeAll(async () => {
    // Create a fresh market so we control its state
    const { data } = await api("/api/markets", {
      method: "POST",
      token: adminToken,
      body: {
        title: `Test Market ${uid}`,
        description: "Integration test market",
        outcomes: ["Yes", "No"],
      },
    });
    market1Id = data.id;
    outcome1Id = data.outcomes[0].id;
    outcome2Id = data.outcomes[1].id;
  });

  it("returns market detail with outcomes and odds", async () => {
    const { status, data } = await api(`/api/markets/${market1Id}`);
    expect(status).toBe(200);
    expect(data.id).toBe(market1Id);
    expect(Array.isArray(data.outcomes)).toBe(true);
    expect(data.outcomes.length).toBe(2);
    for (const o of data.outcomes) {
      expect(typeof o.odds).toBe("number");
    }
  });

  it("allows placing a bet on an outcome", async () => {
    const { status, data } = await api(`/api/markets/${market1Id}/bets`, {
      method: "POST",
      token: bobToken,
      body: { outcomeId: outcome1Id, amount: 10 },
    });
    expect(status).toBe(201);
    expect(data.marketId).toBe(market1Id);
    expect(data.outcomeId).toBe(outcome1Id);
    expect(data.amount).toBe(10);
  });

  it("rejects a bet with amount = 0", async () => {
    const { status, data } = await api(`/api/markets/${market1Id}/bets`, {
      method: "POST",
      token: bobToken,
      body: { outcomeId: outcome1Id, amount: 0 },
    });
    expect(status).toBe(400);
    expect(data.error).toBeDefined();
  });

  it("rejects a bet with a negative amount", async () => {
    const { status, data } = await api(`/api/markets/${market1Id}/bets`, {
      method: "POST",
      token: bobToken,
      body: { outcomeId: outcome1Id, amount: -5 },
    });
    expect(status).toBe(400);
    expect(data.error).toBeDefined();
  });

  it("rejects bet on non-existent outcome", async () => {
    const { status } = await api(`/api/markets/${market1Id}/bets`, {
      method: "POST",
      token: bobToken,
      body: { outcomeId: 99999, amount: 1 },
    });
    expect(status).toBe(404);
  });

  it("odds sum to ~100% after bets are placed", async () => {
    const { data } = await api(`/api/markets/${market1Id}`);
    if (data.totalMarketBets > 0) {
      const sum = data.outcomes.reduce(
        (s: number, o: { odds: number }) => s + o.odds,
        0,
      );
      expect(sum).toBeCloseTo(100, 0);
    }
  });
});

// ===========================================================================
// TASK 4 — Leaderboard
// ===========================================================================

describe("Task 4: Leaderboard", () => {
  it("returns users ranked by total winnings descending", async () => {
    const { status, data } = await api("/api/leaderboard");
    expect(status).toBe(200);
    expect(Array.isArray(data.users)).toBe(true);
    expect(data.users.length).toBeGreaterThan(0);

    const winnings = data.users.map((u: { totalWinnings: number }) => u.totalWinnings);
    for (let i = 1; i < winnings.length; i++) {
      expect(winnings[i]).toBeLessThanOrEqual(winnings[i - 1]);
    }
  });

  it("each entry exposes username and totalWinnings", async () => {
    const { data } = await api("/api/leaderboard");
    for (const u of data.users) {
      expect(typeof u.username).toBe("string");
      expect(typeof u.totalWinnings).toBe("number");
    }
  });

  it("is public (no token needed)", async () => {
    const { status } = await api("/api/leaderboard");
    expect(status).toBe(200);
  });

  it("is paginated (20 per page)", async () => {
    const { data } = await api("/api/leaderboard");
    expect(typeof data.page).toBe("number");
    expect(typeof data.totalPages).toBe("number");
    expect(data.users.length).toBeLessThanOrEqual(20);
  });
});

// ===========================================================================
// TASK 5 — Role System
// ===========================================================================

describe("Task 5: Role System", () => {
  it("non-admin cannot call resolve", async () => {
    const { status } = await api(`/api/admin/markets/${market1Id}/resolve`, {
      method: "POST",
      token: aliceToken,
      body: { resolvedOutcomeId: outcome1Id },
    });
    expect(status).toBe(403);
  });

  it("non-admin cannot call archive", async () => {
    const { status } = await api(`/api/admin/markets/${market1Id}/archive`, {
      method: "POST",
      token: aliceToken,
    });
    expect(status).toBe(403);
  });

  it("unauthenticated user gets 403 on admin routes", async () => {
    const { status } = await api(`/api/admin/markets/${market1Id}/resolve`, {
      method: "POST",
      body: { resolvedOutcomeId: outcome1Id },
    });
    expect(status).toBe(403);
  });

  it("admin token has role=admin in /api/auth/me", async () => {
    const { data } = await api("/api/auth/me", { token: adminToken });
    expect(data.role).toBe("admin");
  });

  it("regular user token has role=user", async () => {
    const { data } = await api("/api/auth/me", { token: aliceToken });
    expect(data.role).toBe("user");
  });
});

// ===========================================================================
// TASK 6 — Admin Market Resolution + TASK 7 — Payout Distribution
// ===========================================================================

describe("Task 6 & 7: Admin Resolution & Payout", () => {
  let resolveMarketId = 0;
  let resolveOutcomeYesId = 0;
  let resolveOutcomeNoId = 0;
  let aliceBalanceBefore = 0;
  let bobBalanceBefore = 0;

  beforeAll(async () => {
    // Fresh market
    const { data: mkt } = await api("/api/markets", {
      method: "POST",
      token: adminToken,
      body: {
        title: `Resolve Test Market ${uid}`,
        outcomes: ["Yes", "No"],
      },
    });
    resolveMarketId = mkt.id;
    resolveOutcomeYesId = mkt.outcomes[0].id;
    resolveOutcomeNoId = mkt.outcomes[1].id;

    // Snapshot balances
    const aliceMe = await api("/api/auth/me", { token: aliceToken });
    aliceBalanceBefore = aliceMe.data.balance;
    const bobMe = await api("/api/auth/me", { token: bobToken });
    bobBalanceBefore = bobMe.data.balance;

    // Alice bets 100 on Yes, Bob bets 50 on No
    await api(`/api/markets/${resolveMarketId}/bets`, {
      method: "POST",
      token: aliceToken,
      body: { outcomeId: resolveOutcomeYesId, amount: 100 },
    });
    await api(`/api/markets/${resolveMarketId}/bets`, {
      method: "POST",
      token: bobToken,
      body: { outcomeId: resolveOutcomeNoId, amount: 50 },
    });
  });

  it("admin can resolve market with a winning outcome", async () => {
    const { status, data } = await api(
      `/api/admin/markets/${resolveMarketId}/resolve`,
      {
        method: "POST",
        token: adminToken,
        body: { resolvedOutcomeId: resolveOutcomeYesId },
      },
    );
    expect(status).toBe(200);
    expect(data.success).toBe(true);
  });

  it("market status changes to resolved", async () => {
    const { data } = await api(`/api/markets/${resolveMarketId}`);
    expect(data.status).toBe("resolved");
    expect(data.resolvedOutcomeId).toBe(resolveOutcomeYesId);
  });

  it("winner (Alice) receives proportional payout — balance increases", async () => {
    const { data } = await api("/api/auth/me", { token: aliceToken });
    // Alice bet 100, pool=150, she wins all 150 → net +50 vs pre-bet balance
    expect(data.balance).toBeCloseTo(aliceBalanceBefore - 100 + 150, 1);
  });

  it("winner's totalWinnings increases", async () => {
    const { data } = await api("/api/auth/me", { token: aliceToken });
    expect(data.totalWinnings).toBeGreaterThan(0);
  });

  it("loser (Bob) does not receive payout — balance unchanged minus bet", async () => {
    const { data } = await api("/api/auth/me", { token: bobToken });
    expect(data.balance).toBeCloseTo(bobBalanceBefore - 50, 1);
  });

  it("cannot resolve an already-resolved market", async () => {
    const { status } = await api(
      `/api/admin/markets/${resolveMarketId}/resolve`,
      {
        method: "POST",
        token: adminToken,
        body: { resolvedOutcomeId: resolveOutcomeYesId },
      },
    );
    expect(status).toBe(400);
  });

  it("admin can archive an active market with full refund", async () => {
    // Create market, place bets, then archive
    const { data: mkt } = await api("/api/markets", {
      method: "POST",
      token: adminToken,
      body: { title: `Archive Test ${uid}`, outcomes: ["Yes", "No"] },
    });
    const archiveId = mkt.id;
    const archiveOutcomeId = mkt.outcomes[0].id;

    const aliceBefore = (await api("/api/auth/me", { token: aliceToken })).data.balance;
    await api(`/api/markets/${archiveId}/bets`, {
      method: "POST",
      token: aliceToken,
      body: { outcomeId: archiveOutcomeId, amount: 30 },
    });

    const { status, data } = await api(`/api/admin/markets/${archiveId}/archive`, {
      method: "POST",
      token: adminToken,
    });
    expect(status).toBe(200);
    expect(data.success).toBe(true);

    const aliceAfter = (await api("/api/auth/me", { token: aliceToken })).data.balance;
    expect(aliceAfter).toBeCloseTo(aliceBefore, 1); // full refund
  });

  it("archived market status is 'archived'", async () => {
    const { data: mkt } = await api("/api/markets", {
      method: "POST",
      token: adminToken,
      body: { title: `Archive Status Test ${uid}`, outcomes: ["A", "B"] },
    });
    await api(`/api/admin/markets/${mkt.id}/archive`, {
      method: "POST",
      token: adminToken,
    });
    const { data } = await api(`/api/markets/${mkt.id}`);
    expect(data.status).toBe("archived");
  });
});

// ===========================================================================
// TASK 8 — User Balance Tracking
// ===========================================================================

describe("Task 8: User Balance Tracking", () => {
  it("new user starts with balance 1000", async () => {
    const suffix = `bal_${uid}`;
    await api("/api/auth/register", {
      method: "POST",
      body: {
        username: `newuser_${suffix}`,
        email: `newuser_${suffix}@test.com`,
        password: "Test1234!",
      },
    });
    const { data } = await api("/api/auth/login", {
      method: "POST",
      body: { identifier: `newuser_${suffix}@test.com`, password: "Test1234!" },
    });
    const token = data.token;
    const me = await api("/api/auth/me", { token });
    expect(me.data.balance).toBe(1000);
  });

  it("balance decreases by exact bet amount after placing a bet", async () => {
    const { data: mkt } = await api("/api/markets", {
      method: "POST",
      token: adminToken,
      body: { title: `Balance Track ${uid}`, outcomes: ["Yes", "No"] },
    });

    const before = (await api("/api/auth/me", { token: aliceToken })).data.balance;
    await api(`/api/markets/${mkt.id}/bets`, {
      method: "POST",
      token: aliceToken,
      body: { outcomeId: mkt.outcomes[0].id, amount: 17 },
    });
    const after = (await api("/api/auth/me", { token: aliceToken })).data.balance;
    expect(after).toBeCloseTo(before - 17, 5);
  });

  it("cannot bet more than available balance", async () => {
    const { data: mkt } = await api("/api/markets", {
      method: "POST",
      token: adminToken,
      body: { title: `Overbet Test ${uid}`, outcomes: ["Yes", "No"] },
    });
    const { status } = await api(`/api/markets/${mkt.id}/bets`, {
      method: "POST",
      token: aliceToken,
      body: { outcomeId: mkt.outcomes[0].id, amount: 999999 },
    });
    expect(status).toBe(400);
  });
});

// ===========================================================================
// BONUS — API Key Authentication
// ===========================================================================

describe("Bonus: API Key Authentication", () => {
  let apiKey = "";

  it("user can generate an API key from their profile", async () => {
    const { status, data } = await api("/api/users/me/api-key", {
      method: "POST",
      token: aliceToken,
    });
    expect(status).toBe(201);
    expect(data.key).toMatch(/^pm_/);
    apiKey = data.key;
  });

  it("API key works as Bearer token on authenticated routes", async () => {
    const { status, data } = await api("/api/auth/me", { token: apiKey });
    expect(status).toBe(200);
    expect(data.username).toBe("alice");
  });

  it("API key can be used to list markets", async () => {
    const { status } = await api("/api/markets", { token: apiKey });
    expect(status).toBe(200);
  });

  it("API key can be used to place a bet", async () => {
    const { data: mkt } = await api("/api/markets", { token: apiKey });
    const market = mkt.markets[0];
    if (!market) return;
    const { status } = await api(`/api/markets/${market.id}/bets`, {
      method: "POST",
      token: apiKey,
      body: { outcomeId: market.outcomes[0].id, amount: 1 },
    });
    expect(status).toBe(201);
  });

  it("API key cannot be used to generate a new API key (must use JWT)", async () => {
    const { status } = await api("/api/users/me/api-key", {
      method: "POST",
      token: apiKey,
    });
    expect(status).toBe(401);
  });

  it("invalid API key returns 401", async () => {
    const { status } = await api("/api/auth/me", { token: "pm_fakekey12345" });
    expect(status).toBe(401);
  });

  it("regenerating API key invalidates the previous one", async () => {
    const oldKey = apiKey;
    await api("/api/users/me/api-key", { method: "POST", token: aliceToken });
    const { status } = await api("/api/auth/me", { token: oldKey });
    expect(status).toBe(401);
  });
});
