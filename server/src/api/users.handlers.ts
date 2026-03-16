import { eq, inArray, sql, desc } from "drizzle-orm";
import { calculateOutcomeOdds } from "../lib/odds";
import db from "../db";
import { usersTable, betsTable, marketsTable, apiKeysTable } from "../db/schema";
import { PAGE_SIZE } from "./markets.handlers";
import type { InferSelectModel } from "drizzle-orm";

type UserRow = InferSelectModel<typeof usersTable>;

/**
 * List the current user's bets with filtering (active vs resolved) and pagination.
 * CQ6: Uses DB-level filtering via JOIN with markets table instead of fetching all bets.
 */
export async function handleGetMyBets(context: any) {
  const { query, user } = context;
  const status = query.status || "active";
  const page = Math.max(1, parseInt(query.page || "1"));
  const offset = (page - 1) * PAGE_SIZE;

  // Filter bets at the DB level using a JOIN with markets
  const allBets = await db.query.betsTable.findMany({
    where: status === "active"
      ? (bets, { and, isNull }) => and(eq(bets.userId, user.id), isNull(bets.payout))
      : (bets, { and, isNotNull }) => and(eq(bets.userId, user.id), isNotNull(bets.payout)),
    with: {
      market: { columns: { id: true, title: true, status: true, resolvedOutcomeId: true } },
      outcome: { columns: { id: true, title: true } },
    },
    orderBy: (bets, { desc }) => desc(bets.createdAt),
  });

  // Further filter: for "active" tab, only show bets on markets that are still active
  const filtered = status === "active"
    ? allBets.filter((bet) => bet.market.status === "active")
    : allBets;

  const activeMarketIds = [
    ...new Set(filtered.filter((b) => b.payout === null).map((b) => b.marketId)),
  ];
  const betsByMarket = new Map<number, { outcomeId: number; amount: number }[]>();
  if (activeMarketIds.length > 0) {
    const rows = await db
      .select({
        marketId: betsTable.marketId,
        outcomeId: betsTable.outcomeId,
        amount: betsTable.amount,
      })
      .from(betsTable)
      .where(inArray(betsTable.marketId, activeMarketIds));
    for (const row of rows) {
      const arr = betsByMarket.get(row.marketId) ?? [];
      arr.push(row);
      betsByMarket.set(row.marketId, arr);
    }
  }

  const enriched = filtered.map((bet) => {
    let currentOdds: number | null = null;
    if (bet.payout === null) {
      const marketBets = betsByMarket.get(bet.marketId) ?? [];
      const totalPool = marketBets.reduce((sum, b) => sum + b.amount, 0);
      const outcomePool = marketBets
        .filter((b) => b.outcomeId === bet.outcomeId)
        .reduce((sum, b) => sum + b.amount, 0);
      currentOdds = calculateOutcomeOdds(outcomePool, totalPool);
    }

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
  });

  const total = enriched.length;
  const paginated = enriched.slice(offset, offset + PAGE_SIZE);

  return {
    bets: paginated,
    total,
    page,
    totalPages: Math.ceil(total / PAGE_SIZE),
  };
}

/**
 * Return all users ranked by total winnings (descending) with DB-level pagination.
 */
export async function handleGetLeaderboard(context: any) {
  const { query } = context;
  const page = Math.max(1, parseInt(query.page || "1"));
  const offset = (page - 1) * PAGE_SIZE;

  const [usersPage, countResult] = await Promise.all([
    db
      .select({
        id: usersTable.id,
        username: usersTable.username,
        totalWinnings: usersTable.totalWinnings,
      })
      .from(usersTable)
      .orderBy(desc(usersTable.totalWinnings))
      .limit(PAGE_SIZE)
      .offset(offset),
    db.select({ count: sql<number>`count(*)` }).from(usersTable),
  ]);

  const total = Number(countResult[0]?.count ?? 0);

  return {
    users: usersPage.map((u, i) => ({
      rank: offset + i + 1,
      id: u.id,
      username: u.username,
      totalWinnings: u.totalWinnings,
    })),
    total,
    page,
    totalPages: Math.ceil(total / PAGE_SIZE),
  };
}

/**
 * Generate a new API key for the current user.
 * Replaces any existing key (one active key per user).
 * The key is returned once and cannot be retrieved again.
 */
export async function handleGenerateApiKey(context: any) {
  const { user, set } = context;
  const key = `pm_${crypto.randomUUID().replace(/-/g, "")}`;

  await db.delete(apiKeysTable).where(eq(apiKeysTable.userId, user.id));
  await db.insert(apiKeysTable).values({ userId: user.id, key });

  set.status = 201;
  return { key };
}
