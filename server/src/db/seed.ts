import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { eq, sql } from "drizzle-orm";
import * as schema from "./schema";
import { hashPassword } from "../lib/auth";

const db = drizzle(new Database(process.env.DB_FILE_NAME || "database.sqlite"), {
  schema,
});

const USERS = [
  { username: "admin",  email: "admin@example.com",  password: "admin123",  role: "admin" as const },
  { username: "alice",  email: "alice@example.com",  password: "alice123",  role: "user" as const },
  { username: "bob",    email: "bob@example.com",    password: "bob123",    role: "user" as const },
  { username: "carol",  email: "carol@example.com",  password: "carol123",  role: "user" as const },
  { username: "david",  email: "david@example.com",  password: "david123",  role: "user" as const },
  { username: "emma",   email: "emma@example.com",   password: "emma123",   role: "user" as const },
  { username: "frank",  email: "frank@example.com",  password: "frank123",  role: "user" as const },
  { username: "grace",  email: "grace@example.com",  password: "grace123",  role: "user" as const },
  { username: "henry",  email: "henry@example.com",  password: "henry123",  role: "user" as const },
  { username: "isabel", email: "isabel@example.com", password: "isabel123", role: "user" as const },
  { username: "jack",   email: "jack@example.com",   password: "jack123",   role: "user" as const },
  { username: "kate",   email: "kate@example.com",   password: "kate123",   role: "user" as const },
  { username: "liam",   email: "liam@example.com",   password: "liam123",   role: "user" as const },
  { username: "mia",    email: "mia@example.com",    password: "mia123",    role: "user" as const },
  { username: "noah",   email: "noah@example.com",   password: "noah123",   role: "user" as const },
];

// Wipe all tables in FK-safe order
async function deleteAllData() {
  console.log("🗑️  Deleting all data...");
  await db.delete(schema.apiKeysTable);
  await db.delete(schema.betsTable);
  await db.delete(schema.marketOutcomesTable);
  await db.delete(schema.marketsTable);
  await db.delete(schema.usersTable);
  console.log("✅ All data deleted\n");
}

// Insert demo users, markets, bets, and apply corresponding balance changes
async function seedDatabase() {
  console.log("🌱 Seeding database with demo data...\n");

  // ── 1. Users ──────────────────────────────────────────────────────────────
  console.log("👤 Creating users...");
  const createdUsers: Array<{ id: number; username: string; password: string; role: string }> = [];

  for (const u of USERS) {
    const passwordHash = await hashPassword(u.password);
    const created = await db
      .insert(schema.usersTable)
      .values({ username: u.username, email: u.email, passwordHash, role: u.role, balance: 1000 })
      .returning();
    createdUsers.push({ id: created[0].id, username: u.username, password: u.password, role: u.role });
    console.log(`  ✓ ${u.username} (${u.role})`);
  }

  // Lookup by username for readability below
  const U = Object.fromEntries(createdUsers.map((u) => [u.username, u])) as Record<
    string,
    { id: number; username: string; password: string; role: string }
  >;

  // Track net balance changes from resolved markets (payout - amount per bet)
  // and total payout amounts for totalWinnings. Applied in bulk at the end.
  const resolvedDelta: Record<number, number> = {};
  const winningsDelta: Record<number, number> = {};

  function recordResolvedBet(userId: number, amount: number, payout: number) {
    resolvedDelta[userId] = (resolvedDelta[userId] ?? 0) + (payout - amount);
    if (payout > 0) winningsDelta[userId] = (winningsDelta[userId] ?? 0) + payout;
  }

  // ── 2. Resolved markets ───────────────────────────────────────────────────
  // Payout formula (parimutuel): winner_payout = bet × (total_pool / winning_pool)
  // All pools chosen to yield clean integer payouts.
  console.log("\n📊 Creating resolved markets...");

  // R1: BTC $50k — Yes won | pool 600, Yes 400, multiplier 1.5×
  const r1 = await db.insert(schema.marketsTable).values({
    title: "Will Bitcoin reach $50k by March 2025?",
    description: "Historical BTC price prediction. Resolved based on CoinGecko spot price data.",
    createdBy: U.admin.id,
    closesAt: new Date("2025-03-31"),
  }).returning();
  const r1out = await db.insert(schema.marketOutcomesTable).values([
    { marketId: r1[0].id, title: "Yes", position: 0 },
    { marketId: r1[0].id, title: "No",  position: 1 },
  ]).returning();
  await db.insert(schema.betsTable).values([
    { userId: U.alice.id, marketId: r1[0].id, outcomeId: r1out[0].id, amount: 200, payout: 300 },
    { userId: U.david.id, marketId: r1[0].id, outcomeId: r1out[0].id, amount: 200, payout: 300 },
    { userId: U.bob.id,   marketId: r1[0].id, outcomeId: r1out[1].id, amount: 100, payout: 0 },
    { userId: U.emma.id,  marketId: r1[0].id, outcomeId: r1out[1].id, amount: 100, payout: 0 },
  ]);
  await db.update(schema.marketsTable)
    .set({ status: "resolved", resolvedOutcomeId: r1out[0].id })
    .where(eq(schema.marketsTable.id, r1[0].id));
  recordResolvedBet(U.alice.id, 200, 300);
  recordResolvedBet(U.david.id, 200, 300);
  recordResolvedBet(U.bob.id,   100, 0);
  recordResolvedBet(U.emma.id,  100, 0);

  // R2: Arsenal Premier League — No won | pool 600, No 300, multiplier 2.0×
  const r2 = await db.insert(schema.marketsTable).values({
    title: "Will Arsenal win the Premier League 2024/25?",
    description: "Football prediction — resolved No (Manchester City won).",
    createdBy: U.admin.id,
    closesAt: new Date("2025-05-25"),
  }).returning();
  const r2out = await db.insert(schema.marketOutcomesTable).values([
    { marketId: r2[0].id, title: "Yes", position: 0 },
    { marketId: r2[0].id, title: "No",  position: 1 },
  ]).returning();
  await db.insert(schema.betsTable).values([
    { userId: U.carol.id, marketId: r2[0].id, outcomeId: r2out[0].id, amount: 200, payout: 0 },
    { userId: U.frank.id, marketId: r2[0].id, outcomeId: r2out[0].id, amount: 100, payout: 0 },
    { userId: U.alice.id, marketId: r2[0].id, outcomeId: r2out[1].id, amount: 200, payout: 400 },
    { userId: U.bob.id,   marketId: r2[0].id, outcomeId: r2out[1].id, amount: 100, payout: 200 },
  ]);
  await db.update(schema.marketsTable)
    .set({ status: "resolved", resolvedOutcomeId: r2out[1].id })
    .where(eq(schema.marketsTable.id, r2[0].id));
  recordResolvedBet(U.carol.id, 200, 0);
  recordResolvedBet(U.frank.id, 100, 0);
  recordResolvedBet(U.alice.id, 200, 400);
  recordResolvedBet(U.bob.id,   100, 200);

  // R3: Fed rate cut Q4 2024 — Yes won | pool 600, Yes 400, multiplier 1.5×
  const r3 = await db.insert(schema.marketsTable).values({
    title: "Will the Fed cut interest rates in Q4 2024?",
    description: "US monetary policy prediction — resolved Yes (cut in November 2024).",
    createdBy: U.admin.id,
    closesAt: new Date("2024-12-31"),
  }).returning();
  const r3out = await db.insert(schema.marketOutcomesTable).values([
    { marketId: r3[0].id, title: "Yes", position: 0 },
    { marketId: r3[0].id, title: "No",  position: 1 },
  ]).returning();
  await db.insert(schema.betsTable).values([
    { userId: U.grace.id,  marketId: r3[0].id, outcomeId: r3out[0].id, amount: 200, payout: 300 },
    { userId: U.henry.id,  marketId: r3[0].id, outcomeId: r3out[0].id, amount: 200, payout: 300 },
    { userId: U.isabel.id, marketId: r3[0].id, outcomeId: r3out[1].id, amount: 100, payout: 0 },
    { userId: U.jack.id,   marketId: r3[0].id, outcomeId: r3out[1].id, amount: 100, payout: 0 },
  ]);
  await db.update(schema.marketsTable)
    .set({ status: "resolved", resolvedOutcomeId: r3out[0].id })
    .where(eq(schema.marketsTable.id, r3[0].id));
  recordResolvedBet(U.grace.id,  200, 300);
  recordResolvedBet(U.henry.id,  200, 300);
  recordResolvedBet(U.isabel.id, 100, 0);
  recordResolvedBet(U.jack.id,   100, 0);

  // R4: Sam Altman returns to OpenAI — Yes won | pool 700, Yes 350, multiplier 2.0×
  const r4 = await db.insert(schema.marketsTable).values({
    title: "Will Sam Altman return as OpenAI CEO after the board dispute?",
    description: "Tech leadership prediction — resolved Yes (returned within days).",
    createdBy: U.admin.id,
    closesAt: new Date("2023-11-22"),
  }).returning();
  const r4out = await db.insert(schema.marketOutcomesTable).values([
    { marketId: r4[0].id, title: "Yes", position: 0 },
    { marketId: r4[0].id, title: "No",  position: 1 },
  ]).returning();
  await db.insert(schema.betsTable).values([
    { userId: U.kate.id, marketId: r4[0].id, outcomeId: r4out[0].id, amount: 350, payout: 700 },
    { userId: U.liam.id, marketId: r4[0].id, outcomeId: r4out[1].id, amount: 150, payout: 0 },
    { userId: U.noah.id, marketId: r4[0].id, outcomeId: r4out[1].id, amount: 200, payout: 0 },
  ]);
  await db.update(schema.marketsTable)
    .set({ status: "resolved", resolvedOutcomeId: r4out[0].id })
    .where(eq(schema.marketsTable.id, r4[0].id));
  recordResolvedBet(U.kate.id, 350, 700);
  recordResolvedBet(U.liam.id, 150, 0);
  recordResolvedBet(U.noah.id, 200, 0);

  // R5: Messi Ballon d'Or 2023 — Yes won | pool 600, Yes 300, multiplier 2.0×
  const r5 = await db.insert(schema.marketsTable).values({
    title: "Will Lionel Messi win the Ballon d'Or 2023?",
    description: "Football award prediction — resolved Yes.",
    createdBy: U.admin.id,
    closesAt: new Date("2023-10-30"),
  }).returning();
  const r5out = await db.insert(schema.marketOutcomesTable).values([
    { marketId: r5[0].id, title: "Yes", position: 0 },
    { marketId: r5[0].id, title: "No",  position: 1 },
  ]).returning();
  await db.insert(schema.betsTable).values([
    { userId: U.alice.id, marketId: r5[0].id, outcomeId: r5out[0].id, amount: 150, payout: 300 },
    { userId: U.carol.id, marketId: r5[0].id, outcomeId: r5out[0].id, amount: 150, payout: 300 },
    { userId: U.bob.id,   marketId: r5[0].id, outcomeId: r5out[1].id, amount: 150, payout: 0 },
    { userId: U.david.id, marketId: r5[0].id, outcomeId: r5out[1].id, amount: 150, payout: 0 },
  ]);
  await db.update(schema.marketsTable)
    .set({ status: "resolved", resolvedOutcomeId: r5out[0].id })
    .where(eq(schema.marketsTable.id, r5[0].id));
  recordResolvedBet(U.alice.id, 150, 300);
  recordResolvedBet(U.carol.id, 150, 300);
  recordResolvedBet(U.bob.id,   150, 0);
  recordResolvedBet(U.david.id, 150, 0);

  // R6: Spot Ethereum ETF approved — Yes won | pool 600, Yes 400, multiplier 1.5×
  const r6 = await db.insert(schema.marketsTable).values({
    title: "Will a spot Ethereum ETF be approved by the SEC in 2024?",
    description: "Crypto regulation prediction — resolved Yes (approved May 2024).",
    createdBy: U.admin.id,
    closesAt: new Date("2024-05-31"),
  }).returning();
  const r6out = await db.insert(schema.marketOutcomesTable).values([
    { marketId: r6[0].id, title: "Yes", position: 0 },
    { marketId: r6[0].id, title: "No",  position: 1 },
  ]).returning();
  await db.insert(schema.betsTable).values([
    { userId: U.emma.id,  marketId: r6[0].id, outcomeId: r6out[0].id, amount: 200, payout: 300 },
    { userId: U.grace.id, marketId: r6[0].id, outcomeId: r6out[0].id, amount: 200, payout: 300 },
    { userId: U.frank.id, marketId: r6[0].id, outcomeId: r6out[1].id, amount: 100, payout: 0 },
    { userId: U.henry.id, marketId: r6[0].id, outcomeId: r6out[1].id, amount: 100, payout: 0 },
  ]);
  await db.update(schema.marketsTable)
    .set({ status: "resolved", resolvedOutcomeId: r6out[0].id })
    .where(eq(schema.marketsTable.id, r6[0].id));
  recordResolvedBet(U.emma.id,  200, 300);
  recordResolvedBet(U.grace.id, 200, 300);
  recordResolvedBet(U.frank.id, 100, 0);
  recordResolvedBet(U.henry.id, 100, 0);

  // R7: X (Twitter) MAU growth 2024 — No won | pool 600, No 300, multiplier 2.0×
  const r7 = await db.insert(schema.marketsTable).values({
    title: "Will X (Twitter) grow its monthly active users in 2024?",
    description: "Social media prediction — resolved No (MAU declined).",
    createdBy: U.admin.id,
    closesAt: new Date("2024-12-31"),
  }).returning();
  const r7out = await db.insert(schema.marketOutcomesTable).values([
    { marketId: r7[0].id, title: "Yes", position: 0 },
    { marketId: r7[0].id, title: "No",  position: 1 },
  ]).returning();
  await db.insert(schema.betsTable).values([
    { userId: U.isabel.id, marketId: r7[0].id, outcomeId: r7out[0].id, amount: 150, payout: 0 },
    { userId: U.kate.id,   marketId: r7[0].id, outcomeId: r7out[0].id, amount: 150, payout: 0 },
    { userId: U.jack.id,   marketId: r7[0].id, outcomeId: r7out[1].id, amount: 150, payout: 300 },
    { userId: U.liam.id,   marketId: r7[0].id, outcomeId: r7out[1].id, amount: 150, payout: 300 },
  ]);
  await db.update(schema.marketsTable)
    .set({ status: "resolved", resolvedOutcomeId: r7out[1].id })
    .where(eq(schema.marketsTable.id, r7[0].id));
  recordResolvedBet(U.isabel.id, 150, 0);
  recordResolvedBet(U.kate.id,   150, 0);
  recordResolvedBet(U.jack.id,   150, 300);
  recordResolvedBet(U.liam.id,   150, 300);

  // R8: Apple stock $200 by end of 2024 — Yes won | pool 600, Yes 400, multiplier 1.5×
  const r8 = await db.insert(schema.marketsTable).values({
    title: "Will Apple (AAPL) stock reach $200 by end of 2024?",
    description: "Stock price prediction — resolved Yes.",
    createdBy: U.admin.id,
    closesAt: new Date("2024-12-31"),
  }).returning();
  const r8out = await db.insert(schema.marketOutcomesTable).values([
    { marketId: r8[0].id, title: "Yes", position: 0 },
    { marketId: r8[0].id, title: "No",  position: 1 },
  ]).returning();
  await db.insert(schema.betsTable).values([
    { userId: U.mia.id,   marketId: r8[0].id, outcomeId: r8out[0].id, amount: 200, payout: 300 },
    { userId: U.alice.id, marketId: r8[0].id, outcomeId: r8out[0].id, amount: 200, payout: 300 },
    { userId: U.noah.id,  marketId: r8[0].id, outcomeId: r8out[1].id, amount: 100, payout: 0 },
    { userId: U.bob.id,   marketId: r8[0].id, outcomeId: r8out[1].id, amount: 100, payout: 0 },
  ]);
  await db.update(schema.marketsTable)
    .set({ status: "resolved", resolvedOutcomeId: r8out[0].id })
    .where(eq(schema.marketsTable.id, r8[0].id));
  recordResolvedBet(U.mia.id,   200, 300);
  recordResolvedBet(U.alice.id, 200, 300);
  recordResolvedBet(U.noah.id,  100, 0);
  recordResolvedBet(U.bob.id,   100, 0);

  console.log("  ✓ 8 resolved markets");

  // ── 3. Archived markets ───────────────────────────────────────────────────
  // Full refund: payout = amount, net balance effect = 0 per user
  console.log("\n📦 Creating archived markets...");

  const ar1 = await db.insert(schema.marketsTable).values({
    title: "Will it snow in NYC on New Year's Eve 2024?",
    description: "Weather prediction — archived with full refund (data unavailable).",
    createdBy: U.admin.id,
    closesAt: new Date("2025-01-01"),
  }).returning();
  const ar1out = await db.insert(schema.marketOutcomesTable).values([
    { marketId: ar1[0].id, title: "Yes", position: 0 },
    { marketId: ar1[0].id, title: "No",  position: 1 },
  ]).returning();
  await db.insert(schema.betsTable).values([
    { userId: U.alice.id, marketId: ar1[0].id, outcomeId: ar1out[0].id, amount: 100, payout: 100 },
    { userId: U.bob.id,   marketId: ar1[0].id, outcomeId: ar1out[1].id, amount: 150, payout: 150 },
    { userId: U.carol.id, marketId: ar1[0].id, outcomeId: ar1out[1].id, amount: 100, payout: 100 },
    { userId: U.david.id, marketId: ar1[0].id, outcomeId: ar1out[0].id, amount: 100, payout: 100 },
  ]);
  await db.update(schema.marketsTable)
    .set({ status: "archived" })
    .where(eq(schema.marketsTable.id, ar1[0].id));

  const ar2 = await db.insert(schema.marketsTable).values({
    title: "Will Tesla Cybertruck be recalled by NHTSA in 2024?",
    description: "Automotive prediction — archived with full refund.",
    createdBy: U.admin.id,
    closesAt: new Date("2024-12-31"),
  }).returning();
  const ar2out = await db.insert(schema.marketOutcomesTable).values([
    { marketId: ar2[0].id, title: "Yes", position: 0 },
    { marketId: ar2[0].id, title: "No",  position: 1 },
  ]).returning();
  await db.insert(schema.betsTable).values([
    { userId: U.emma.id,  marketId: ar2[0].id, outcomeId: ar2out[0].id, amount: 200, payout: 200 },
    { userId: U.frank.id, marketId: ar2[0].id, outcomeId: ar2out[1].id, amount: 100, payout: 100 },
    { userId: U.grace.id, marketId: ar2[0].id, outcomeId: ar2out[0].id, amount: 150, payout: 150 },
    { userId: U.henry.id, marketId: ar2[0].id, outcomeId: ar2out[1].id, amount: 100, payout: 100 },
  ]);
  await db.update(schema.marketsTable)
    .set({ status: "archived" })
    .where(eq(schema.marketsTable.id, ar2[0].id));

  const ar3 = await db.insert(schema.marketsTable).values({
    title: "Will Netflix raise subscription prices in 2024?",
    description: "Entertainment prediction — archived with full refund.",
    createdBy: U.admin.id,
    closesAt: new Date("2024-12-31"),
  }).returning();
  const ar3out = await db.insert(schema.marketOutcomesTable).values([
    { marketId: ar3[0].id, title: "Yes", position: 0 },
    { marketId: ar3[0].id, title: "No",  position: 1 },
  ]).returning();
  await db.insert(schema.betsTable).values([
    { userId: U.isabel.id, marketId: ar3[0].id, outcomeId: ar3out[0].id, amount: 150, payout: 150 },
    { userId: U.jack.id,   marketId: ar3[0].id, outcomeId: ar3out[0].id, amount: 100, payout: 100 },
    { userId: U.kate.id,   marketId: ar3[0].id, outcomeId: ar3out[1].id, amount: 200, payout: 200 },
    { userId: U.liam.id,   marketId: ar3[0].id, outcomeId: ar3out[1].id, amount: 100, payout: 100 },
  ]);
  await db.update(schema.marketsTable)
    .set({ status: "archived" })
    .where(eq(schema.marketsTable.id, ar3[0].id));

  const ar4 = await db.insert(schema.marketsTable).values({
    title: "Will Dogecoin reach $1 by end of 2024?",
    description: "Crypto price prediction — archived with full refund.",
    createdBy: U.admin.id,
    closesAt: new Date("2024-12-31"),
  }).returning();
  const ar4out = await db.insert(schema.marketOutcomesTable).values([
    { marketId: ar4[0].id, title: "Yes", position: 0 },
    { marketId: ar4[0].id, title: "No",  position: 1 },
  ]).returning();
  await db.insert(schema.betsTable).values([
    { userId: U.mia.id,   marketId: ar4[0].id, outcomeId: ar4out[1].id, amount: 150, payout: 150 },
    { userId: U.noah.id,  marketId: ar4[0].id, outcomeId: ar4out[0].id, amount: 100, payout: 100 },
    { userId: U.alice.id, marketId: ar4[0].id, outcomeId: ar4out[0].id, amount:  50, payout:  50 },
    { userId: U.bob.id,   marketId: ar4[0].id, outcomeId: ar4out[1].id, amount:  75, payout:  75 },
  ]);
  await db.update(schema.marketsTable)
    .set({ status: "archived" })
    .where(eq(schema.marketsTable.id, ar4[0].id));

  console.log("  ✓ 4 archived markets (bets refunded)");

  // ── 4. Active markets ─────────────────────────────────────────────────────
  console.log("\n🟢 Creating active markets...");

  const a1 = await db.insert(schema.marketsTable).values({
    title: "Will Bitcoin reach $200k by end of 2026?",
    description: "BTC bull-run prediction. Resolves based on CoinGecko daily close on Dec 31, 2026.",
    createdBy: U.admin.id,
    closesAt: new Date("2026-12-31"),
  }).returning();
  const a1out = await db.insert(schema.marketOutcomesTable).values([
    { marketId: a1[0].id, title: "Yes", position: 0 },
    { marketId: a1[0].id, title: "No",  position: 1 },
  ]).returning();

  const a2 = await db.insert(schema.marketsTable).values({
    title: "Will Ethereum surpass Bitcoin in market cap by end of 2026?",
    description: "The 'flippening' — will ETH market cap exceed BTC at any point before Dec 31, 2026?",
    createdBy: U.admin.id,
    closesAt: new Date("2026-12-31"),
  }).returning();
  const a2out = await db.insert(schema.marketOutcomesTable).values([
    { marketId: a2[0].id, title: "Yes", position: 0 },
    { marketId: a2[0].id, title: "No",  position: 1 },
  ]).returning();

  const a3 = await db.insert(schema.marketsTable).values({
    title: "Will OpenAI release GPT-5 by end of 2026?",
    description: "AI model release prediction. Resolves on official OpenAI product announcement.",
    createdBy: U.admin.id,
    closesAt: new Date("2026-12-31"),
  }).returning();
  const a3out = await db.insert(schema.marketOutcomesTable).values([
    { marketId: a3[0].id, title: "Yes",   position: 0 },
    { marketId: a3[0].id, title: "No",    position: 1 },
    { marketId: a3[0].id, title: "Maybe", position: 2 },
  ]).returning();

  const a4 = await db.insert(schema.marketsTable).values({
    title: "Will SpaceX land humans on Mars by 2030?",
    description: "Space exploration prediction. Resolves on confirmed crewed Mars landing.",
    createdBy: U.admin.id,
    closesAt: new Date("2030-12-31"),
  }).returning();
  const a4out = await db.insert(schema.marketOutcomesTable).values([
    { marketId: a4[0].id, title: "Yes", position: 0 },
    { marketId: a4[0].id, title: "No",  position: 1 },
  ]).returning();

  const a5 = await db.insert(schema.marketsTable).values({
    title: "Will the S&P 500 reach 7,500 points by end of 2026?",
    description: "US stock market index prediction. Resolves on S&P 500 end-of-day closing price on Dec 31, 2026.",
    createdBy: U.admin.id,
    closesAt: new Date("2026-12-31"),
  }).returning();
  const a5out = await db.insert(schema.marketOutcomesTable).values([
    { marketId: a5[0].id, title: "Yes", position: 0 },
    { marketId: a5[0].id, title: "No",  position: 1 },
  ]).returning();

  const a6 = await db.insert(schema.marketsTable).values({
    title: "Will Apple release AR glasses in 2026?",
    description: "Apple hardware prediction. Resolves on confirmed retail availability anywhere in 2026.",
    createdBy: U.admin.id,
    closesAt: new Date("2026-12-31"),
  }).returning();
  const a6out = await db.insert(schema.marketOutcomesTable).values([
    { marketId: a6[0].id, title: "Yes", position: 0 },
    { marketId: a6[0].id, title: "No",  position: 1 },
  ]).returning();

  const a7 = await db.insert(schema.marketsTable).values({
    title: "Who will win the 2026 FIFA World Cup?",
    description: "World Cup winner prediction. Tournament hosted in USA, Canada & Mexico.",
    createdBy: U.admin.id,
    closesAt: new Date("2026-07-19"),
  }).returning();
  const a7out = await db.insert(schema.marketOutcomesTable).values([
    { marketId: a7[0].id, title: "Brazil",    position: 0 },
    { marketId: a7[0].id, title: "France",    position: 1 },
    { marketId: a7[0].id, title: "Germany",   position: 2 },
    { marketId: a7[0].id, title: "Argentina", position: 3 },
    { marketId: a7[0].id, title: "Other",     position: 4 },
  ]).returning();

  const a8 = await db.insert(schema.marketsTable).values({
    title: "Will AI surpass human performance on all major academic benchmarks by end of 2026?",
    description: "AI capabilities prediction. Resolves when a single AI system scores above 95th-percentile human performance on MMLU, GPQA, and MATH simultaneously.",
    createdBy: U.admin.id,
    closesAt: new Date("2026-12-31"),
  }).returning();
  const a8out = await db.insert(schema.marketOutcomesTable).values([
    { marketId: a8[0].id, title: "Yes", position: 0 },
    { marketId: a8[0].id, title: "No",  position: 1 },
  ]).returning();

  // Active bets — payout null (pending). Each user bets on 3–5 markets.
  const activeBets = [
    // A1: BTC $200k
    { userId: U.alice.id, marketId: a1[0].id, outcomeId: a1out[0].id, amount: 100 }, // Yes
    { userId: U.david.id, marketId: a1[0].id, outcomeId: a1out[0].id, amount: 200 }, // Yes
    { userId: U.frank.id, marketId: a1[0].id, outcomeId: a1out[1].id, amount: 150 }, // No
    { userId: U.grace.id, marketId: a1[0].id, outcomeId: a1out[0].id, amount: 100 }, // Yes
    { userId: U.henry.id, marketId: a1[0].id, outcomeId: a1out[1].id, amount: 200 }, // No
    { userId: U.jack.id,  marketId: a1[0].id, outcomeId: a1out[0].id, amount: 150 }, // Yes
    // A2: ETH flippening
    { userId: U.bob.id,    marketId: a2[0].id, outcomeId: a2out[0].id, amount: 100 }, // Yes
    { userId: U.carol.id,  marketId: a2[0].id, outcomeId: a2out[1].id, amount: 150 }, // No
    { userId: U.emma.id,   marketId: a2[0].id, outcomeId: a2out[0].id, amount: 200 }, // Yes
    { userId: U.isabel.id, marketId: a2[0].id, outcomeId: a2out[1].id, amount: 100 }, // No
    { userId: U.kate.id,   marketId: a2[0].id, outcomeId: a2out[0].id, amount: 150 }, // Yes
    { userId: U.noah.id,   marketId: a2[0].id, outcomeId: a2out[0].id, amount:  50 }, // Yes
    // A3: GPT-5 by 2026
    { userId: U.alice.id, marketId: a3[0].id, outcomeId: a3out[0].id, amount: 150 }, // Yes
    { userId: U.bob.id,   marketId: a3[0].id, outcomeId: a3out[2].id, amount: 100 }, // Maybe
    { userId: U.david.id, marketId: a3[0].id, outcomeId: a3out[1].id, amount: 100 }, // No
    { userId: U.liam.id,  marketId: a3[0].id, outcomeId: a3out[0].id, amount: 200 }, // Yes
    { userId: U.mia.id,   marketId: a3[0].id, outcomeId: a3out[2].id, amount: 150 }, // Maybe
    // A4: SpaceX Mars
    { userId: U.carol.id,  marketId: a4[0].id, outcomeId: a4out[1].id, amount: 100 }, // No
    { userId: U.frank.id,  marketId: a4[0].id, outcomeId: a4out[0].id, amount: 100 }, // Yes
    { userId: U.henry.id,  marketId: a4[0].id, outcomeId: a4out[1].id, amount: 100 }, // No
    { userId: U.isabel.id, marketId: a4[0].id, outcomeId: a4out[0].id, amount: 150 }, // Yes
    { userId: U.jack.id,   marketId: a4[0].id, outcomeId: a4out[0].id, amount: 100 }, // Yes
    { userId: U.kate.id,   marketId: a4[0].id, outcomeId: a4out[0].id, amount: 100 }, // Yes
    // A5: S&P 500 at 7,500
    { userId: U.bob.id,   marketId: a5[0].id, outcomeId: a5out[1].id, amount:  50 }, // No
    { userId: U.emma.id,  marketId: a5[0].id, outcomeId: a5out[0].id, amount: 100 }, // Yes
    { userId: U.grace.id, marketId: a5[0].id, outcomeId: a5out[1].id, amount: 150 }, // No
    { userId: U.liam.id,  marketId: a5[0].id, outcomeId: a5out[0].id, amount: 100 }, // Yes
    { userId: U.mia.id,   marketId: a5[0].id, outcomeId: a5out[1].id, amount: 100 }, // No
    { userId: U.noah.id,  marketId: a5[0].id, outcomeId: a5out[0].id, amount: 150 }, // Yes
    // A6: Apple AR glasses 2026
    { userId: U.alice.id, marketId: a6[0].id, outcomeId: a6out[1].id, amount: 100 }, // No
    { userId: U.carol.id, marketId: a6[0].id, outcomeId: a6out[0].id, amount: 100 }, // Yes
    { userId: U.david.id, marketId: a6[0].id, outcomeId: a6out[1].id, amount: 150 }, // No
    { userId: U.frank.id, marketId: a6[0].id, outcomeId: a6out[0].id, amount: 100 }, // Yes
    { userId: U.henry.id, marketId: a6[0].id, outcomeId: a6out[0].id, amount:  50 }, // Yes
    { userId: U.kate.id,  marketId: a6[0].id, outcomeId: a6out[1].id, amount: 100 }, // No
    // A7: FIFA World Cup 2026
    { userId: U.alice.id,  marketId: a7[0].id, outcomeId: a7out[0].id, amount:  50 }, // Brazil
    { userId: U.bob.id,    marketId: a7[0].id, outcomeId: a7out[1].id, amount: 100 }, // France
    { userId: U.carol.id,  marketId: a7[0].id, outcomeId: a7out[3].id, amount: 100 }, // Argentina
    { userId: U.david.id,  marketId: a7[0].id, outcomeId: a7out[2].id, amount:  50 }, // Germany
    { userId: U.emma.id,   marketId: a7[0].id, outcomeId: a7out[0].id, amount: 100 }, // Brazil
    { userId: U.frank.id,  marketId: a7[0].id, outcomeId: a7out[4].id, amount: 100 }, // Other
    { userId: U.grace.id,  marketId: a7[0].id, outcomeId: a7out[0].id, amount: 100 }, // Brazil
    { userId: U.henry.id,  marketId: a7[0].id, outcomeId: a7out[1].id, amount:  50 }, // France
    { userId: U.isabel.id, marketId: a7[0].id, outcomeId: a7out[3].id, amount: 100 }, // Argentina
    { userId: U.jack.id,   marketId: a7[0].id, outcomeId: a7out[0].id, amount: 100 }, // Brazil
    { userId: U.kate.id,   marketId: a7[0].id, outcomeId: a7out[1].id, amount: 100 }, // France
    { userId: U.liam.id,   marketId: a7[0].id, outcomeId: a7out[3].id, amount: 100 }, // Argentina
    // A8: AI academic benchmarks
    { userId: U.grace.id,  marketId: a8[0].id, outcomeId: a8out[0].id, amount: 100 }, // Yes
    { userId: U.isabel.id, marketId: a8[0].id, outcomeId: a8out[1].id, amount: 100 }, // No
    { userId: U.jack.id,   marketId: a8[0].id, outcomeId: a8out[0].id, amount: 100 }, // Yes
    { userId: U.liam.id,   marketId: a8[0].id, outcomeId: a8out[1].id, amount: 100 }, // No
    { userId: U.mia.id,    marketId: a8[0].id, outcomeId: a8out[0].id, amount: 100 }, // Yes
    { userId: U.noah.id,   marketId: a8[0].id, outcomeId: a8out[1].id, amount: 100 }, // No
  ];

  await db.insert(schema.betsTable).values(activeBets);
  console.log("  ✓ 8 active markets with bets");

  // ── 5. Apply all balance updates in bulk ──────────────────────────────────
  console.log("\n💰 Applying balance updates...");

  // Compute pending deductions from the activeBets array
  const pendingDelta: Record<number, number> = {};
  for (const bet of activeBets) {
    pendingDelta[bet.userId] = (pendingDelta[bet.userId] ?? 0) - bet.amount;
  }

  for (const user of createdUsers) {
    const resolved = resolvedDelta[user.id] ?? 0;
    const winnings = winningsDelta[user.id] ?? 0;
    const pending  = pendingDelta[user.id] ?? 0; // negative
    const totalDelta = resolved + pending;

    if (totalDelta !== 0 || winnings !== 0) {
      await db.update(schema.usersTable)
        .set({
          balance: sql`balance + ${totalDelta}`,
          totalWinnings: sql`total_winnings + ${winnings}`,
        })
        .where(eq(schema.usersTable.id, user.id));
    }
  }

  // ── 6. Summary ────────────────────────────────────────────────────────────
  const finalUsers = await db.query.usersTable.findMany({
    columns: { id: true, username: true, balance: true, totalWinnings: true, role: true },
    orderBy: (t, { asc }) => asc(t.username),
  });

  const totalBalance    = finalUsers.reduce((s, u) => s + u.balance, 0);
  const totalPending    = activeBets.reduce((s, b) => s + b.amount, 0);
  const startingCapital = USERS.length * 1000;

  console.log("\n" + "=".repeat(72));
  console.log("✅ SEED COMPLETE!");
  console.log("=".repeat(72));
  console.log("\n📋 Demo accounts:");
  console.log("  " + "─".repeat(68));
  console.log(
    `  ${"username".padEnd(10)} ${"password".padEnd(13)} ${"role".padEnd(7)} ${"balance".padStart(10)} ${"winnings".padStart(10)}`,
  );
  console.log("  " + "─".repeat(68));
  for (const u of finalUsers) {
    const seedUser = USERS.find((s) => s.username === u.username);
    console.log(
      `  ${u.username.padEnd(10)} ${(seedUser?.password ?? "").padEnd(13)} ${u.role.padEnd(7)} ` +
      `${("$" + u.balance.toFixed(2)).padStart(10)} ${("$" + u.totalWinnings.toFixed(2)).padStart(10)}`,
    );
  }
  console.log("  " + "─".repeat(68));
  console.log(
    `  ${"TOTAL".padEnd(10)} ${" ".padEnd(13)} ${" ".padEnd(7)} ` +
    `${("$" + totalBalance.toFixed(2)).padStart(10)} (+ $${totalPending} pending)`,
  );
  console.log(
    `\n  Conservation: $${totalBalance.toFixed(2)} balances + $${totalPending} pending = ` +
    `$${(totalBalance + totalPending).toFixed(2)} ` +
    `(started: $${startingCapital.toFixed(2)}) ${totalBalance + totalPending === startingCapital ? "✓" : "✗ MISMATCH"}`,
  );
  console.log("\n  Markets: 8 active · 8 resolved · 4 archived");
  console.log("=".repeat(72));
}

// Parse the CLI argument and dispatch to the appropriate db operation
async function main() {
  const command = process.argv[2];

  if (command === "reset") {
    await deleteAllData();
    await seedDatabase();
  } else if (command === "seed") {
    await seedDatabase();
  } else if (command === "delete") {
    await deleteAllData();
  } else {
    console.log("Usage:");
    console.log("  bun run db:seed        # Seed with demo data");
    console.log("  bun run db:reset       # Delete all and reseed");
    console.log("  bun run db:delete      # Delete all data");
  }
}

main().catch(console.error);
