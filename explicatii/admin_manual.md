# PredictMarket — Admin Manual

> This guide covers **admin-specific capabilities**. For general usage (browsing, betting, profile), see [user_manual.md](./user_manual.md).

---

## Admin vs Regular User

Admins have all the same capabilities as regular users, plus:

| Capability | Regular User | Admin |
|------------|:---:|:---:|
| Browse markets | ✅ | ✅ |
| Create markets | ✅ | ✅ |
| Place bets | ✅ | ✅ |
| View leaderboard | ✅ | ✅ |
| Generate API keys | ✅ | ✅ |
| **Resolve markets** | ❌ | ✅ |
| **Archive markets** | ❌ | ✅ |

The admin badge appears as a gradient pill next to your username in the navbar.

---

## Resolving a Market

Resolving a market means **declaring the winning outcome**. This triggers automatic payout distribution.

### From the Dashboard
1. Find an **Active** market card
2. Click the **Resolve** button (visible only to admins)
3. A confirmation dialog opens — select the **winning outcome** from the radio buttons
4. Review the odds/percentages to see how much each outcome was bet on
5. Click **Resolve Market**

### From the Market Detail Page
1. Open any active market's detail page
2. Scroll to the **Admin Actions** card at the bottom
3. Click **Resolve Market**
4. Select the winning outcome from the list
5. Click **Confirm Resolve**

### What Happens on Resolution?

The payout is calculated automatically using the **parimutuel model**:

```
payout(user) = (user_bet / total_bet_on_winner) × total_pool
```

**Example:**
- Total pool: $1,000
- Alice bet $300 on "Yes" (winner), Bob bet $200 on "Yes"
- Total on winner: $500
- Alice receives: (300/500) × 1000 = **$600** (profit: $300)
- Bob receives: (200/500) × 1000 = **$400** (profit: $200)
- All bets on "No" → payout = $0

**Edge case — nobody bet on the winner:**
If no one bet on the winning outcome, **all bets are refunded** (everyone gets their money back).

### After Resolution
- Market status changes to **Resolved**
- The winning outcome is highlighted with a green ✓
- User bet results show as Won/Lost on their profile and on the market card
- The market cannot be resolved again

---

## Archiving a Market

Archiving cancels a market and **fully refunds all pending bets**.

### From the Dashboard
1. Find an **Active** market card
2. Click the **Archive** button
3. Confirm in the dialog — this action cannot be undone

### From the Market Detail Page
1. Open the active market's detail page
2. Scroll to **Admin Actions**
3. Click **Archive Market**
4. Confirm in the browser dialog

### What Happens on Archive?
- Every bettor receives their **full bet amount** back
- Market status changes to **Archived**
- User bet results show as **Refunded** (gray badge)

### When to Archive?
- The market question is no longer relevant
- The market was created with errors/typos
- External circumstances make the question unanswerable
- You want to cancel the market without choosing a winner

---

## Money Conservation

The system guarantees that **no money is created or destroyed**:

```
SUM(all user balances) + SUM(pending bets) = constant
```

- Every user starts with $1,000
- With 15 demo users: total = $15,000
- Placing a bet: balance decreases, bet pool increases
- Resolving: pool redistributed proportionally to winners
- Archiving: pool returned in full to all bettors

You can verify this by checking user balances after resolve/archive operations.

---

## Admin API Endpoints

All admin endpoints require a JWT token with `role: "admin"`:

| Method | Endpoint | Action |
|--------|----------|--------|
| POST | `/api/admin/markets/:id/resolve` | Resolve with `{ resolvedOutcomeId }` |
| POST | `/api/admin/markets/:id/archive` | Archive (no body needed) |

**Error responses:**
- `403` — not an admin
- `400` — market not active, or invalid outcome ID
- `404` — market not found

---

## Demo Admin Account

After running `bun run db:reset`:

| Field | Value |
|-------|-------|
| Username | `admin` |
| Password | `admin123` |
| Role | admin |
| Starting Balance | $1,000.00 |
