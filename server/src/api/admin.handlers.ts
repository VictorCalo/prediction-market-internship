import { and, eq, sql } from "drizzle-orm";
import db from "../db";
import { usersTable, marketsTable, marketOutcomesTable, betsTable } from "../db/schema";

/**
 * Resolve a market by selecting an outcome as the winner.
 * Distributes the total pool proportionally to winning bettors.
 * If no one bet on the winning outcome, all bets are refunded.
 */
export async function handleResolveMarket(context: any) {
  const { params, body, set } = context;
  const marketId = params.id;
  const { resolvedOutcomeId } = body;

  const market = await db.query.marketsTable.findFirst({
    where: eq(marketsTable.id, marketId),
    with: { bets: true },
  });

  if (!market) {
    set.status = 404;
    return { error: "Market not found" };
  }
  if (market.status !== "active") {
    set.status = 400;
    return { error: "Market is not active" };
  }

  const outcome = await db.query.marketOutcomesTable.findFirst({
    where: and(
      eq(marketOutcomesTable.id, resolvedOutcomeId),
      eq(marketOutcomesTable.marketId, marketId),
    ),
  });
  if (!outcome) {
    set.status = 400;
    return { error: "Invalid outcome for this market" };
  }

  const totalPool = market.bets.reduce((sum, b) => sum + b.amount, 0);
  const winningBets = market.bets.filter((b) => b.outcomeId === resolvedOutcomeId);
  const winningPool = winningBets.reduce((sum, b) => sum + b.amount, 0);

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(marketsTable)
        .set({ status: "resolved", resolvedOutcomeId })
        .where(eq(marketsTable.id, marketId));

      if (winningPool === 0) {
        for (const bet of market.bets) {
          await tx.update(betsTable).set({ payout: bet.amount }).where(eq(betsTable.id, bet.id));
          await tx
            .update(usersTable)
            .set({ balance: sql`balance + ${bet.amount}` })
            .where(eq(usersTable.id, bet.userId));
        }
      } else {
        for (const bet of winningBets) {
          const payout = (bet.amount / winningPool) * totalPool;
          await tx.update(betsTable).set({ payout }).where(eq(betsTable.id, bet.id));
          await tx
            .update(usersTable)
            .set({
              balance: sql`balance + ${payout}`,
              totalWinnings: sql`total_winnings + ${payout}`,
            })
            .where(eq(usersTable.id, bet.userId));
        }
        const losingBets = market.bets.filter((b) => b.outcomeId !== resolvedOutcomeId);
        for (const bet of losingBets) {
          await tx.update(betsTable).set({ payout: 0 }).where(eq(betsTable.id, bet.id));
        }
      }
    });
  } catch {
    set.status = 500;
    return { error: "Failed to resolve market" };
  }

  return { success: true };
}

/**
 * Archive an active market and refund all pending bets in full.
 */
export async function handleArchiveMarket(context: any) {
  const { params, set } = context;
  const marketId = params.id;

  const market = await db.query.marketsTable.findFirst({
    where: eq(marketsTable.id, marketId),
    with: { bets: { where: (bets, { isNull }) => isNull(bets.payout) } },
  });

  if (!market) {
    set.status = 404;
    return { error: "Market not found" };
  }
  if (market.status !== "active") {
    set.status = 400;
    return { error: "Market is not active" };
  }

  try {
    await db.transaction(async (tx) => {
      await tx
        .update(marketsTable)
        .set({ status: "archived" })
        .where(eq(marketsTable.id, marketId));

      for (const bet of market.bets) {
        await tx.update(betsTable).set({ payout: bet.amount }).where(eq(betsTable.id, bet.id));
        await tx
          .update(usersTable)
          .set({ balance: sql`balance + ${bet.amount}` })
          .where(eq(usersTable.id, bet.userId));
      }
    });
  } catch {
    set.status = 500;
    return { error: "Failed to archive market" };
  }

  return { success: true };
}
