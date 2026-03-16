import { and, asc, desc, eq, sql } from "drizzle-orm";
import { calculateOutcomeOdds } from "../lib/odds";
import db from "../db";
import {
  usersTable,
  marketsTable,
  marketOutcomesTable,
  betsTable,
} from "../db/schema";
import {
  validateBet,
  validateMarketCreation,
  validateNoDuplicateOutcomes,
} from "../lib/validation";
import type { InferSelectModel } from "drizzle-orm";

type UserRow = InferSelectModel<typeof usersTable>;

/** Maximum number of items returned per page across all list endpoints. */
export const PAGE_SIZE = 20;

/**
 * Create a new market with the given outcomes.
 * Any authenticated user can create markets.
 */
export async function handleCreateMarket(context: any) {
  const { body, set, user } = context;
  const { title, description, outcomes, closesAt } = body;
  const errors = validateMarketCreation(title, description || "", outcomes, closesAt);

  if (errors.length > 0) {
    set.status = 400;
    return { error: errors.map((e) => e.message).join(", ") };
  }

  const duplicateErrors = validateNoDuplicateOutcomes(outcomes);
  if (duplicateErrors.length > 0) {
    set.status = 400;
    return { error: duplicateErrors.map((e) => e.message).join(", ") };
  }

  const market = await db
    .insert(marketsTable)
    .values({
      title,
      description: description || null,
      createdBy: user.id,
      closesAt: closesAt ? new Date(closesAt) : null,
    })
    .returning();

  const outcomeIds = await db
    .insert(marketOutcomesTable)
    .values(
      outcomes.map((title: string, index: number) => ({
        marketId: market[0]!.id,
        title,
        position: index,
      })),
    )
    .returning();

  set.status = 201;
  return {
    id: market[0]!.id,
    title: market[0]!.title,
    description: market[0]!.description,
    status: market[0]!.status,
    closesAt: market[0]!.closesAt,
    outcomes: outcomeIds,
  };
}

/**
 * Place a bet on a specific outcome of an active market.
 * Validates balance and deducts the amount within a transaction.
 */
export async function handlePlaceBet(context: any) {
  const { params, body, set, user } = context;
  const marketId = params.id;
  const { outcomeId, amount } = body;
  const errors = validateBet(amount);

  if (errors.length > 0) {
    set.status = 400;
    return { error: errors.map((e) => e.message).join(", ") };
  }

  const market = await db.query.marketsTable.findFirst({
    where: eq(marketsTable.id, marketId),
  });

  if (!market) {
    set.status = 404;
    return { error: "Market not found" };
  }

  if (market.status !== "active") {
    set.status = 400;
    return { error: "Market is not active" };
  }

  if (market.closesAt && new Date() > new Date(market.closesAt)) {
    set.status = 400;
    return { error: "Market has passed its closing date" };
  }

  const outcome = await db.query.marketOutcomesTable.findFirst({
    where: and(
      eq(marketOutcomesTable.id, outcomeId),
      eq(marketOutcomesTable.marketId, marketId),
    ),
  });

  if (!outcome) {
    set.status = 404;
    return { error: "Outcome not found" };
  }

  if (user.balance < amount) {
    set.status = 400;
    return { error: "Insufficient balance" };
  }

  const bet = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(betsTable)
      .values({
        userId: user.id,
        marketId,
        outcomeId,
        amount: Number(amount),
      })
      .returning();

    await tx
      .update(usersTable)
      .set({ balance: sql`balance - ${amount}` })
      .where(eq(usersTable.id, user.id));

    return inserted[0]!;
  });

  set.status = 201;
  return {
    id: bet.id,
    userId: bet.userId,
    marketId: bet.marketId,
    outcomeId: bet.outcomeId,
    amount: bet.amount,
  };
}

function getMarketsOrderBy(sort: string, order: string) {
  const orderDir = order === "asc" ? asc : desc;

  if (sort === "closes") {
    return [orderDir(marketsTable.closesAt), asc(marketsTable.createdAt)] as const;
  }

  return [orderDir(marketsTable.createdAt)] as const;
}

/**
 * List markets with filtering, sorting, and pagination.
 *
 * Sort options:
 * - `date` (default): by creation date (DB-level pagination)
 * - `closes`: by closing date (DB-level pagination)
 * - `pool`: by total bet amount (SQL subquery + DB pagination)
 * - `participants`: by unique bettor count (SQL subquery + DB pagination)
 */
export async function handleListMarkets(context: any) {
  const { query, user } = context;
  const statusFilter = query.status || "active";
  const sort = query.sort || "date";
  const order = query.order || "desc";
  const page = Math.max(1, parseInt(query.page || "1"));
  const offset = (page - 1) * PAGE_SIZE;

  type MarketStatus = "active" | "resolved" | "archived";
  const validStatuses: MarketStatus[] = ["active", "resolved", "archived"];
  const safeStatus: MarketStatus = validStatuses.includes(statusFilter as MarketStatus)
    ? (statusFilter as MarketStatus)
    : "active";

  // For pool and participants sorting, use SQL aggregate subqueries
  if (sort === "pool" || sort === "participants") {
    return handleAggregatedListMarkets(safeStatus, sort, order, page, offset, user ?? null);
  }

  const orderBy = getMarketsOrderBy(sort, order);

  const [markets, countResult] = await Promise.all([
    db.query.marketsTable.findMany({
      where: eq(marketsTable.status, safeStatus),
      with: {
        creator: { columns: { username: true } },
        outcomes: { orderBy: (outcomes, { asc }) => asc(outcomes.position) },
        bets: { columns: { userId: true, amount: true, outcomeId: true, payout: true } },
      },
      orderBy: [...orderBy],
      limit: PAGE_SIZE,
      offset,
    }),
    db.select({ count: sql<number>`count(*)` })
      .from(marketsTable)
      .where(eq(marketsTable.status, safeStatus)),
  ]);

  const total = Number(countResult[0]?.count ?? 0);

  return {
    markets: markets.map((m) => enrichMarket(m, user ?? null)),
    total,
    page,
    totalPages: Math.ceil(total / PAGE_SIZE),
  };
}

/**
 * Handle sort by pool or participants using SQL-level aggregation and pagination.
 */
type MarketStatus = "active" | "resolved" | "archived";

async function handleAggregatedListMarkets(
  status: MarketStatus,
  sort: string,
  order: string,
  page: number,
  offset: number,
  user: UserRow | null,
) {
  // Get market IDs sorted by aggregate, with pagination at SQL level
  const orderDir = order === "asc" ? asc : desc;

  const aggregateColumn = sort === "pool"
    ? sql<number>`COALESCE(SUM(${betsTable.amount}), 0)`
    : sql<number>`COUNT(DISTINCT ${betsTable.userId})`;

  const sortedIds = await db
    .select({
      marketId: marketsTable.id,
      agg: aggregateColumn,
    })
    .from(marketsTable)
    .leftJoin(betsTable, eq(betsTable.marketId, marketsTable.id))
    .where(eq(marketsTable.status, status))
    .groupBy(marketsTable.id)
    .orderBy(orderDir(aggregateColumn))
    .limit(PAGE_SIZE)
    .offset(offset);

  const ids = sortedIds.map((r) => r.marketId);

  if (ids.length === 0) {
    const countResult = await db.select({ count: sql<number>`count(*)` })
      .from(marketsTable)
      .where(eq(marketsTable.status, status));
    return { markets: [], total: Number(countResult[0]?.count ?? 0), page, totalPages: 0 };
  }

  // Fetch full market data for those IDs
  const markets = await db.query.marketsTable.findMany({
    where: (m, { inArray }) => inArray(m.id, ids),
    with: {
      creator: { columns: { username: true } },
      outcomes: { orderBy: (outcomes, { asc }) => asc(outcomes.position) },
      bets: { columns: { userId: true, amount: true, outcomeId: true, payout: true } },
    },
  });

  // Preserve the SQL sort order
  const marketMap = new Map(markets.map((m) => [m.id, m]));
  const ordered = ids.map((id) => marketMap.get(id)!).filter(Boolean);

  const countResult = await db.select({ count: sql<number>`count(*)` })
    .from(marketsTable)
    .where(eq(marketsTable.status, status));
  const total = Number(countResult[0]?.count ?? 0);

  return {
    markets: ordered.map((m) => enrichMarket(m, user)),
    total,
    page,
    totalPages: Math.ceil(total / PAGE_SIZE),
  };
}

type MarketWithRelations = Awaited<ReturnType<typeof db.query.marketsTable.findMany>>[number] & {
  creator: { username: string } | null;
  outcomes: { id: number; title: string; position: number }[];
  bets: { userId: number; amount: number; outcomeId: number; payout: number | null }[];
};

/**
 * Enrich a raw market row with computed fields (odds, pool, participants, userBet).
 * F6: Aggregates all bets from the same user on the same market into a single userBet summary.
 */
function enrichMarket(market: MarketWithRelations, user: UserRow | null) {
  const totalPool = market.bets.reduce((sum, b) => sum + b.amount, 0);
  const participants = new Set(market.bets.map((b) => b.userId)).size;

  // F6: Aggregate all bets from this user on this market
  let userBet: { outcomeTitle: string; amount: number; payout: number | null; result: string } | undefined;
  if (user && (market.status === "resolved" || market.status === "archived")) {
    const myBets = market.bets.filter((b) => b.userId === user.id);
    if (myBets.length > 0) {
      const totalAmount = myBets.reduce((sum, b) => sum + b.amount, 0);
      const totalPayout = myBets.every((b) => b.payout !== null)
        ? myBets.reduce((sum, b) => sum + (b.payout ?? 0), 0)
        : null;

      // Pick outcome labels (may span multiple outcomes)
      const outcomeNames = [...new Set(myBets.map((b) => {
        return market.outcomes.find((o) => o.id === b.outcomeId)?.title ?? "";
      }))].filter(Boolean);

      let result = "pending";
      if (totalPayout !== null) {
        if (market.status === "archived") result = "refunded";
        else if (totalPayout > 0) result = "won";
        else result = "lost";
      }

      userBet = {
        outcomeTitle: outcomeNames.join(", "),
        amount: totalAmount,
        payout: totalPayout,
        result,
      };
    }
  }

  return {
    id: market.id,
    title: market.title,
    description: market.description,
    status: market.status,
    createdAt: market.createdAt,
    closesAt: market.closesAt,
    creator: market.creator?.username,
    resolvedOutcomeId: market.resolvedOutcomeId,
    outcomes: market.outcomes.map((outcome) => {
      const outcomeBets = market.bets
        .filter((b) => b.outcomeId === outcome.id)
        .reduce((sum, b) => sum + b.amount, 0);
      return {
        id: outcome.id,
        title: outcome.title,
        odds: calculateOutcomeOdds(outcomeBets, totalPool),
        totalBets: outcomeBets,
      };
    }),
    totalMarketBets: totalPool,
    participants,
    ...(userBet ? { userBet } : {}),
  };
}

/**
 * Fetch a single market by ID with full outcome and bet data.
 */
export async function handleGetMarket(context: any) {
  const { params, set } = context;
  const market = await db.query.marketsTable.findFirst({
    where: eq(marketsTable.id, params.id),
    with: {
      creator: { columns: { username: true } },
      outcomes: { orderBy: (outcomes, { asc }) => asc(outcomes.position) },
    },
  });

  if (!market) {
    set.status = 404;
    return { error: "Market not found" };
  }

  const allBets = await db
    .select()
    .from(betsTable)
    .where(eq(betsTable.marketId, params.id));
  const totalMarketBets = allBets.reduce((sum, b) => sum + b.amount, 0);
  const participants = new Set(allBets.map((b) => b.userId)).size;

  return {
    id: market.id,
    title: market.title,
    description: market.description,
    status: market.status,
    createdAt: market.createdAt,
    closesAt: market.closesAt,
    creator: market.creator?.username,
    resolvedOutcomeId: market.resolvedOutcomeId,
    outcomes: market.outcomes.map((outcome) => {
      const outcomeBets = allBets
        .filter((b) => b.outcomeId === outcome.id)
        .reduce((sum, b) => sum + b.amount, 0);
      return {
        id: outcome.id,
        title: outcome.title,
        odds: calculateOutcomeOdds(outcomeBets, totalMarketBets),
        totalBets: outcomeBets,
      };
    }),
    totalMarketBets,
    participants,
  };
}
