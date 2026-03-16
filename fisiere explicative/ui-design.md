# Prediction Markets — UI Design Specification

> **Author:** Victor
> **Created:** 2026-03-10
> **Source:** Wireframe from `cerinte internship/p4.png` + design language extrapolated to all pages
> **Companion docs:** [architecture.md](./architecture.md) | [requirements.md](./requirements.md)

---

## 1. Design Language (extracted from wireframe p4.png)

The wireframe establishes a clean, minimal, black-and-white design with a light blue-gray page background. Every design decision below is derived from or consistent with that wireframe.

### Color Palette

| Token | Hex | Used for |
|---|---|---|
| `--bg-page` | `#EEF2FF` | Page background (light blue-gray) |
| `--bg-card` | `#FFFFFF` | Card backgrounds |
| `--bg-card-footer` | `#F3F4F6` | Card footer section (Total Market Value area) |
| `--color-primary` | `#111111` | Primary buttons, active tab, badges |
| `--color-primary-hover` | `#333333` | Button hover state |
| `--color-text-main` | `#111111` | Headings, primary text |
| `--color-text-sub` | `#6B7280` | Subtext (e.g. "By: alice", labels) |
| `--color-border` | `#E5E7EB` | Card borders, dividers |
| `--color-success` | `#16A34A` | "Won" badge, positive outcomes |
| `--color-danger` | `#DC2626` | "Lost" badge, error messages |
| `--color-warning` | `#D97706` | "Pending" badge |
| `--color-tab-inactive-bg` | `#FFFFFF` | Inactive tab background |
| `--color-tab-inactive-text`| `#374151` | Inactive tab text |

### Typography

| Element | Font | Size | Weight |
|---|---|---|---|
| Page title ("Markets") | Inter / system-ui | 28px | 700 (Bold) |
| Card title | Inter / system-ui | 16px | 700 (Bold) |
| Section heading | Inter / system-ui | 18px | 600 (Semibold) |
| Body / labels | Inter / system-ui | 14px | 400 (Regular) |
| Percentage (odds) | Inter / system-ui | 16px | 700 (Bold) |
| Subtext ("By: alice") | Inter / system-ui | 13px | 400 (Regular) |
| Button text | Inter / system-ui | 14px | 500 (Medium) |
| Pool amount ("$775.00") | Inter / system-ui | 22px | 700 (Bold) |

**Font stack:** `'Inter', ui-sans-serif, system-ui, -apple-system, sans-serif`

### Spacing

| Token | Value | Used for |
|---|---|---|
| `--space-xs` | 4px | Tight internal spacing |
| `--space-sm` | 8px | Between small elements |
| `--space-md` | 16px | Card padding, section gaps |
| `--space-lg` | 24px | Between cards, major sections |
| `--space-xl` | 32px | Page-level padding |

### Border Radius

| Element | Radius |
|---|---|
| Cards | 8px |
| Buttons | 6px |
| Badges/tags | 4px |
| Input fields | 6px |
| Tabs | 6px |

### Shadows

| Element | Shadow |
|---|---|
| Cards | `0 1px 3px rgba(0,0,0,0.10), 0 1px 2px rgba(0,0,0,0.06)` |
| Modals / dialogs | `0 10px 25px rgba(0,0,0,0.15)` |

---

## 2. Layout System

### Page Shell

```
┌─────────────────────────────────────────────┐
│              NAVBAR (sticky, white)          │
├─────────────────────────────────────────────┤
│                                             │
│   PAGE CONTENT (bg: --bg-page)              │
│   max-width: 1200px, centered               │
│   padding: 32px 24px                        │
│                                             │
└─────────────────────────────────────────────┘
```

### Dashboard Grid

Cards are displayed in a **responsive CSS grid**:
- Desktop (≥1024px): 3 columns
- Tablet (≥640px): 2 columns
- Mobile (<640px): 1 column

```css
display: grid;
grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
gap: 24px;
```

---

## 3. Component Specifications

### 3.1 Navbar

```
┌──────────────────────────────────────────────────────────┐
│  📊 PredictMarket   Dashboard  Leaderboard  Profile   │
│                                    Balance: $1,234.00  Logout │
└──────────────────────────────────────────────────────────┘
```

- Background: white, bottom border `1px solid --color-border`
- Height: 56px
- Logo: bold text + icon, links to `/`
- Nav links: text buttons, active link underlined
- Balance: displayed in green if > 1000, gray if ≤ 1000
- Logout: text button, right-aligned
- On mobile: hamburger menu collapses nav links

---

### 3.2 Market Card

Extracted directly from wireframe p4.png:

```
┌─────────────────────────────────────────┐
│  Will Bitcoin reach $100k by end      [Active] │
│  of 2024?                               │
│  By: alice                              │
│─────────────────────────────────────────│
│  Yes                          25.81%   │
│  $200.00 total                          │
│                                         │
│  No                           74.19%   │
│  $575.00 total                          │
│─────────────────────────────────────────│
│  Total Market Value                     │
│  $775.00                                │
│─────────────────────────────────────────│
│          [ Place Bet ]                  │
└─────────────────────────────────────────┘
```

**Status badge variants:**
- `Active` — black background, white text
- `Resolved` — green background, white text
- `Archived` — gray background, white text

**Admin variant** (when `user.role === 'admin'` and market is Active):
- Replace "Place Bet" with two buttons: `[ Resolve ]` `[ Archive ]`
- Both buttons trigger `ConfirmDialog` before executing

**Resolved card variant:**
- Status badge changes to green "Resolved"
- Show winning outcome highlighted (bold + checkmark icon)
- "Place Bet" button is hidden

---

### 3.3 Odds Bar (OddsBar component)

Visual representation of the pool distribution:

```
Yes  ████████████████░░░░░░░░░░░░░░  25.81%
No   ░░░░░░░░░░░░░░░░████████████████  74.19%
```

Implementation:
```tsx
<div className="w-full bg-gray-200 rounded-full h-2">
  <div
    className="bg-gray-900 h-2 rounded-full transition-all duration-500"
    style={{ width: `${percentage}%` }}
  />
</div>
```

- Bar color: `--color-primary` (`#111111`)
- Track color: `--color-border` (`#E5E7EB`)
- Height: 8px
- Transition: 500ms ease for smooth real-time updates

---

### 3.4 Tab Filters (Dashboard)

```
[ Active Markets ] [ Resolved Markets ] [ Archived ]
```

- Active tab: black background, white text
- Inactive tab: white background, dark text, border
- Clicking a tab resets page to 1 and refetches with new `status` filter

---

### 3.5 Sort Dropdown (Dashboard)

```
Sort by: [ Date Created ▾ ]
```

Options:
- Date Created (default)
- Total Pool Size
- Number of Participants

Positioned top-right of the market grid, inline with the tab bar.

---

### 3.6 Pagination

```
← Previous    Page 2 of 7    Next →
```

- Shown below every paginated list
- "Previous" disabled on page 1
- "Next" disabled on last page
- Centered horizontally

---

### 3.7 Bet Form (MarketDetail page)

```
┌────────────────────────────────────┐
│  Place your bet                    │
│                                    │
│  Choose outcome:                   │
│  ○ Yes  (25.81%)                   │
│  ● No   (74.19%)  ← selected       │
│                                    │
│  Amount (USD):                     │
│  [ 100.00                       ]  │
│  Your balance: $1,234.00           │
│                                    │
│  [ Place Bet ]                     │
│                                    │
│  ⚠ Amount must be a positive number│
└────────────────────────────────────┘
```

- Outcome selection: radio buttons with label + current percentage
- Amount: number input, min=0.01, step=0.01
- Balance displayed below input for reference
- Error message in red below submit button
- Submit button disabled while request is in flight (shows "Placing...")

---

### 3.8 Confirmation Dialog (ConfirmDialog component)

```
┌──────────────────────────────────────────┐
│  Resolve Market                          │
│──────────────────────────────────────────│
│  Are you sure you want to resolve this   │
│  market with outcome "Yes"?              │
│                                          │
│  This will distribute payouts to winners │
│  and cannot be undone.                   │
│                                          │
│  [ Cancel ]          [ Confirm ]         │
└──────────────────────────────────────────┘
```

- Backdrop: semi-transparent dark overlay
- Dialog: white, centered, max-width 400px
- "Cancel": gray outlined button
- "Confirm": black filled button
- ESC key closes dialog

---

### 3.9 Loading State

```
┌─────────────────────────────────────────┐
│  ░░░░░░░░░░░░░░░░░░░░░░   (skeleton)    │
│  ░░░░░░░░░░░░░  ░░░░                    │
│  ░░░░░░░  ░░░░░░░░░░░░░                 │
└─────────────────────────────────────────┘
```

Use **skeleton loading** (gray pulsing blocks) for the first load of market cards and lists. For subsequent polls (background refetch), show data immediately — no spinner interrupts the user.

```tsx
// TanStack Query provides isLoading (first load) vs isFetching (background)
// Only show skeleton on isLoading, not on isFetching
```

---

### 3.10 Empty State

```
        📭

   No active markets yet.

   Be the first to create one!

        [ Create Market ]
```

- Centered vertically and horizontally in the content area
- Icon: relevant emoji or SVG
- Subtext in `--color-text-sub`
- CTA button links to `/markets/new`

---

## 4. Page-by-Page Layout

### 4.1 Dashboard (`/`)

```
┌──────────────────────────────────────────────────────────┐
│ NAVBAR                                                   │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  Markets                            [ Create Market ]   │
│  Welcome back, Victor!                                   │
│                                                          │
│  [Active Markets] [Resolved Markets] [Archived]          │
│                               Sort by: [Date Created ▾]  │
│                                                          │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐               │
│  │  Card 1  │  │  Card 2  │  │  Card 3  │               │
│  └──────────┘  └──────────┘  └──────────┘               │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐               │
│  │  Card 4  │  │  Card 5  │  │  Card 6  │               │
│  └──────────┘  └──────────┘  └──────────┘               │
│                                                          │
│            ← Previous    Page 1 of 3    Next →           │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

---

### 4.2 Market Detail (`/markets/:id`)

```
┌──────────────────────────────────────────────────────────┐
│ NAVBAR                                                   │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  ← Back to Markets                                       │
│                                                          │
│  Will Bitcoin reach $100k by end of 2024?   [Active]    │
│  Created by: alice · 3 days ago                          │
│                                                          │
│  ┌──────────────────────────┐  ┌──────────────────────┐  │
│  │  BET DISTRIBUTION        │  │  PLACE BET           │  │
│  │                          │  │                      │  │
│  │  Yes  ████░░░░  25.81%   │  │  Choose outcome:     │  │
│  │  No   ░░░█████  74.19%   │  │  ○ Yes (25.81%)      │  │
│  │                          │  │  ● No  (74.19%)      │  │
│  │  Total Pool: $775.00     │  │                      │  │
│  │  Participants: 8         │  │  Amount: [100.00]    │  │
│  │                          │  │  Balance: $1,234.00  │  │
│  │                          │  │                      │  │
│  │                          │  │  [ Place Bet ]       │  │
│  └──────────────────────────┘  └──────────────────────┘  │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

On mobile: cards stack vertically (distribution chart above, bet form below).

---

### 4.3 Create Market (`/markets/new`)

```
┌──────────────────────────────────────────────────────────┐
│ NAVBAR                                                   │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  Create a New Market                                     │
│                                                          │
│  Market Question                                         │
│  [ Will Bitcoin reach $200k by end of 2025?          ]  │
│                                                          │
│  Outcomes (minimum 2)                                    │
│  [ Yes                                        ] [✕]     │
│  [ No                                         ] [✕]     │
│  [ + Add Outcome ]                                       │
│                                                          │
│  [ Cancel ]                      [ Create Market ]       │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

- Min 2 outcomes, max 6 outcomes
- Each outcome row: text input + remove button (disabled when only 2 remain)
- "Add Outcome" button adds a new empty input row
- "Create Market": primary black button
- "Cancel": gray outlined button, links back to `/`

---

### 4.4 User Profile (`/profile`)

```
┌──────────────────────────────────────────────────────────┐
│ NAVBAR                                                   │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  My Profile                                              │
│  @victor  ·  Balance: $1,234.00  ·  Total Winnings: $600 │
│                                                          │
│  ── Active Bets ──────────────────────────────────────── │
│                                                          │
│  Market               Outcome  Amount  Current Odds      │
│  ─────────────────────────────────────────────────────   │
│  Will Bitcoin reach…  Yes      $100    25.81%   [Pending]│
│  Will it rain in NYC? No       $50     33.33%   [Pending]│
│                                                          │
│              ← Previous    Page 1 of 1    Next →         │
│                                                          │
│  ── Resolved Bets ─────────────────────────────────────  │
│                                                          │
│  Market               Outcome  Amount  Payout   Result   │
│  ─────────────────────────────────────────────────────   │
│  Will BTC reach 50k?  Yes      $150    $581.25  [Won ✓]  │
│  Will Arsenal win?    Yes      $100    $0.00    [Lost ✗]  │
│                                                          │
│              ← Previous    Page 1 of 1    Next →         │
│                                                          │
│  ── API Key ────────────────────────────────────────────  │
│  sk_••••••••••••••••••••••••  [ Regenerate ]             │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

Badge colors:
- `[Pending]` — yellow/amber background
- `[Won ✓]` — green background
- `[Lost ✗]` — red background

---

### 4.5 Leaderboard (`/leaderboard`)

```
┌──────────────────────────────────────────────────────────┐
│ NAVBAR                                                   │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  Leaderboard                                             │
│  Top earners by total winnings                           │
│                                                          │
│   #   Username        Total Winnings                     │
│  ─────────────────────────────────────────────────────   │
│  🥇  alice            $600.00                            │
│  🥈  bob              $200.00                            │
│  🥉  carol            $0.00                              │
│   4   victor          $0.00                              │
│                                                          │
│              ← Previous    Page 1 of 1    Next →         │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

- Top 3 rows: gold/silver/bronze medal emoji
- Current user's row: subtly highlighted (light blue background)
- Table: full-width, alternating row shades for readability

---

### 4.6 Login / Register (`/login`)

```
┌──────────────────────────────────────────────────────────┐
│ NAVBAR (minimal — only logo)                             │
├──────────────────────────────────────────────────────────┤
│                                                          │
│          ┌────────────────────────────┐                  │
│          │                            │                  │
│          │  📊 PredictMarket          │                  │
│          │                            │                  │
│          │  [ Login ]  [ Register ]   │                  │
│          │  ─────────────────────     │                  │
│          │  Username                  │                  │
│          │  [                      ]  │                  │
│          │  Password                  │                  │
│          │  [                      ]  │                  │
│          │                            │                  │
│          │  [ Log In ]                │                  │
│          │                            │                  │
│          │  ⚠ Invalid credentials     │                  │
│          └────────────────────────────┘                  │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

- Card centered vertically and horizontally on page
- Tab switcher: "Login" / "Register" — same card, different fields
- Register adds a second password field (confirm password) — client-side match validation
- Error messages displayed inline within the card

---

## 5. Responsive Breakpoints

| Breakpoint | Width | Changes |
|---|---|---|
| Mobile | < 640px | Single column grid; tables scroll horizontally; hamburger nav |
| Tablet | 640px – 1023px | Two column grid; full nav visible |
| Desktop | ≥ 1024px | Three column grid; full layout as designed |

Tailwind classes used: `sm:`, `md:`, `lg:` prefixes.

---

## 6. Accessibility Notes

- All buttons have descriptive `aria-label` where the label alone is not sufficient
- Error messages are linked to their input via `aria-describedby`
- Color is never the **only** indicator of state — badges always include text (Won/Lost, not just green/red)
- Tab order follows visual reading order
- Focus outlines are visible (not removed with `outline: none` without replacement)

---

## 7. Tailwind Configuration

Custom tokens added to `tailwind.config.ts`:

```ts
theme: {
  extend: {
    colors: {
      page: '#EEF2FF',
      card: '#FFFFFF',
      primary: '#111111',
    },
    fontFamily: {
      sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
    },
  },
}
```

---

*This document defines the complete visual specification. All UI implementation follows this spec.*
