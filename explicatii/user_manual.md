# PredictMarket — User Manual

## Getting Started

### Creating an Account
1. Click **Register** in the top-right corner of the navbar
2. Fill in your **username**, **email**, and **password** (minimum 6 characters)
   - A password strength indicator will guide you toward a strong password
3. Click **Sign Up** — you'll be logged in automatically with a starting balance of **$1,000.00**

### Logging In
- Click **Login** in the navbar
- Enter your **email or username** along with your password
- You'll be redirected to the Markets dashboard upon success

---

## Browsing Markets

### Dashboard
The main page displays all prediction markets organized by status:
- **Active** — markets accepting bets right now
- **Resolved** — markets whose outcomes have been determined
- **Archived** — cancelled markets where all bets were refunded

These tabs are visible to everyone, even without logging in.

### Sorting & Filtering
Use the controls above the market grid to sort by:
- **Date Created** — newest or oldest first
- **Closing Date** — soonest closing or latest
- **Pool Size** — largest or smallest total bets
- **Participants** — most or fewest bettors

Click the arrow button (↑/↓) to toggle ascending/descending order. A descriptive label (e.g., "Newest first") appears next to it.

### Market Cards
Each card shows:
- **Title** and **creator**
- **Creation date** (relative: "2d ago", "1mo ago")
- **Number of participants**
- **Closing date** (with urgency coloring if close to deadline)
- **Outcomes** with **percentage odds** and colored bars
- **Total pool** — the combined value of all bets
- **Your bet result** — if you bet on a resolved/archived market, your outcome (Won/Lost/Refunded) appears on the card

---

## Creating a Market

Any logged-in user can create a market:

1. Click **+ Create Market** on the dashboard
2. Fill in:
   - **Title** (minimum 5 characters) — phrase it as a question, e.g., "Will Bitcoin reach $100k by 2026?"
   - **Description** (optional) — additional context
   - **Outcomes** (2–6 options) — e.g., "Yes" and "No", or multiple choices
   - **Closing Date** (optional) — after this date, no new bets are accepted
3. Click **Create Market**

You'll be redirected to your new market's detail page.

---

## Placing Bets

1. Navigate to any **active** market (click "Place Bet" on a card or open its detail page)
2. Select an **outcome** you want to bet on
3. Enter a **bet amount** (must be > $0 and within your available balance)
4. Click **Place Bet**
5. A green confirmation "✓ Bet placed successfully!" appears and auto-hides after 3 seconds

### What Happens to Your Money?
- Your balance is **instantly deducted** by the bet amount
- If the outcome you picked wins → you receive a **proportional share of the entire pool**
- If you lose → your bet is gone (it was paid to the winners)
- If the market is archived → you are **fully refunded**

### Understanding Odds
Odds are displayed as percentages and update in real-time as bets come in:
- **50% odds** means half of the total pool is bet on that outcome
- Higher odds = more people agree with you = smaller potential profit
- Lower odds = fewer people agree = larger potential profit if correct

**Formula:** Your payout = (your bet ÷ total bet on winning outcome) × total pool

---

## Your Profile

Click your **username** in the navbar to access your profile page:

### Stats
- **Balance** — your current available funds
- **Total Winnings** — cumulative earnings from resolved markets

### Active Bets
A table of your pending bets showing:
- Market name (clickable link to the market)
- Your chosen outcome
- Amount staked
- Current odds

### Bet History
A table of your resolved bets showing:
- Market name
- Your chosen outcome
- Amount staked
- Payout received (if any)
- Result badge: **Won** (green), **Lost** (red), or **Refunded** (gray)

### API Key
For programmatic access, you can generate an API key:
1. Click **Generate API Key**
2. Copy the key (format: `pm_xxxx...`) — it's shown **only once**
3. Use it as a Bearer token: `Authorization: Bearer pm_xxxx...`

---

## Leaderboard

Accessible from the navbar — visible to everyone (no login required).

Shows all users ranked by **Total Winnings** (descending):
- 🥇 🥈 🥉 medals for the top 3
- Your own row is highlighted in blue
- Paginated (20 per page)

---

## Tips & Tricks

- **Diversify** — you can place multiple bets on the same market, even on different outcomes
- **Watch the odds** — they update every 5 seconds as other users bet
- **Check closing dates** — once a market closes, no more bets are accepted
- **Bet early** — betting when odds are low gives higher potential returns
