import {
  sqliteTable,
  text,
  real,
  integer,
  uniqueIndex,
  index,
} from "drizzle-orm/sqlite-core";
import { relations } from "drizzle-orm";

// Users table
export const usersTable = sqliteTable(
  "users",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    username: text("username").notNull().unique(),
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    role: text("role", { enum: ["user", "admin"] }).notNull().default("user"),
    balance: real("balance").notNull().default(1000),
    totalWinnings: real("total_winnings").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => ({
    usernameIdx: uniqueIndex("users_username_idx").on(table.username),
    emailIdx: uniqueIndex("users_email_idx").on(table.email),
  }),
);

// Markets table
export const marketsTable = sqliteTable(
  "markets",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    title: text("title").notNull(),
    description: text("description"),
    status: text("status", { enum: ["active", "resolved", "archived"] })
      .notNull()
      .default("active"),
    createdBy: integer("created_by")
      .notNull()
      .references(() => usersTable.id),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
    closesAt: integer("closes_at", { mode: "timestamp" }),
    resolvedOutcomeId: integer("resolved_outcome_id"),
  },
  (table) => ({
    createdByIdx: index("markets_created_by_idx").on(table.createdBy),
    statusIdx: index("markets_status_idx").on(table.status),
    createdAtIdx: index("markets_created_at_idx").on(table.createdAt),
    closesAtIdx: index("markets_closes_at_idx").on(table.closesAt),
  }),
);

// Market Outcomes table
export const marketOutcomesTable = sqliteTable(
  "market_outcomes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    marketId: integer("market_id")
      .notNull()
      .references(() => marketsTable.id),
    title: text("title").notNull(),
    position: integer("position").notNull(),
  },
  (table) => ({
    marketIdIdx: index("market_outcomes_market_id_idx").on(table.marketId),
  }),
);

// Bets table
export const betsTable = sqliteTable(
  "bets",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => usersTable.id),
    marketId: integer("market_id")
      .notNull()
      .references(() => marketsTable.id),
    outcomeId: integer("outcome_id")
      .notNull()
      .references(() => marketOutcomesTable.id),
    amount: real("amount").notNull(),
    // null = pending, 0 = lost, positive = won or refunded
    payout: real("payout"),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => ({
    userIdIdx: index("bets_user_id_idx").on(table.userId),
    marketIdIdx: index("bets_market_id_idx").on(table.marketId),
    outcomeIdIdx: index("bets_outcome_id_idx").on(table.outcomeId),
  }),
);

// API Keys table (bonus)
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

// Relations
export const usersRelations = relations(usersTable, ({ many }) => ({
  createdMarkets: many(marketsTable, { relationName: "market_creator" }),
  bets: many(betsTable, { relationName: "user_bets" }),
  apiKeys: many(apiKeysTable),
}));

export const marketsRelations = relations(marketsTable, ({ one, many }) => ({
  creator: one(usersTable, {
    fields: [marketsTable.createdBy],
    references: [usersTable.id],
    relationName: "market_creator",
  }),
  outcomes: many(marketOutcomesTable, { relationName: "market_outcomes" }),
  bets: many(betsTable, { relationName: "market_bets" }),
  resolvedOutcome: one(marketOutcomesTable, {
    fields: [marketsTable.resolvedOutcomeId],
    references: [marketOutcomesTable.id],
    relationName: "resolved_outcome",
  }),
}));

export const marketOutcomesRelations = relations(marketOutcomesTable, ({ one, many }) => ({
  market: one(marketsTable, {
    fields: [marketOutcomesTable.marketId],
    references: [marketsTable.id],
    relationName: "market_outcomes",
  }),
  bets: many(betsTable, { relationName: "outcome_bets" }),
  resolvedByMarkets: many(marketsTable, { relationName: "resolved_outcome" }),
}));

export const betsRelations = relations(betsTable, ({ one }) => ({
  user: one(usersTable, {
    fields: [betsTable.userId],
    references: [usersTable.id],
    relationName: "user_bets",
  }),
  market: one(marketsTable, {
    fields: [betsTable.marketId],
    references: [marketsTable.id],
    relationName: "market_bets",
  }),
  outcome: one(marketOutcomesTable, {
    fields: [betsTable.outcomeId],
    references: [marketOutcomesTable.id],
    relationName: "outcome_bets",
  }),
}));

export const apiKeysRelations = relations(apiKeysTable, ({ one }) => ({
  user: one(usersTable, {
    fields: [apiKeysTable.userId],
    references: [usersTable.id],
  }),
}));
