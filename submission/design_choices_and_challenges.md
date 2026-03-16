> **Note:** For more detailed documentation, including the full implementation plan and development phases, please refer to the **"Fisiere explicative"** folder and also **" explicatii"** folder.

### PredictMarket — Design Choices & Challenges

#### Design Choices:

1. Auth: JWT Tokens Instead of Cookie Sessions
Original plan: Cookie-based sessions with a `sessions` table and `@elysiajs/cookie`.
What I implemented: JWT Bearer tokens stored in `localStorage`.
Why: The starter template already came wired up with JWT (`@elysiajs/jwt`). Switching to cookies would have meant gutting and rewriting the existing auth layer just for the sake of it. JWT is stateless—so no `sessions` table, no server-side session management, and no cookie parsing. 

2. Frontend: TanStack Start + Tailwind CSS Instead of Plain React + Vanilla CSS
Original plan: Plain React with Vite, vanilla CSS.
What I implemented: TanStack Start (with TanStack Router), Tailwind CSS 4.
Why: The starter had these preconfigured. Instead of ripping them out, I decided to take full advantage of them:
* TanStack Router gives me type-safe, file-based routing (want a new page? just drop a file in `src/routes/`).
* Tailwind keeps my styles right next to my components so I'm not constantly switching files.


3. CORS: @elysiajs/cors Instead of Vite Proxy
Original plan: Use Vite's built-in proxy to route requests from `:3000` to `:4001`.
What I implemented: The `@elysiajs/cors` plugin with `origin: "*"` on the backend.
Why: Direct CORS makes debugging so much easier. In DevTools, I see the actual URL (`localhost:4001`) instead of requests hidden behind a proxy. Plus, it behaves exactly the same in dev and prod (Vite proxy is dev-only). Setting `origin: "*"` is permissive, but totally fine for a demo. Obviously, in a real production environment, I'd lock this down to the specific frontend domain.

4. Market Creation: Open to All Authenticated Users
Original plan: Limit market creation to admins only.
What I implemented: Any logged-in user can create a market.
Why: The requirements specifically said "The application should allow users to create and participate in prediction markets on various topics". Locking creation behind an admin role would make the demo feel super restricted. Opening it up makes it feel like an actual platform (like Polymarket). Admins still have a crucial role: only they can resolve or archive markets, which acts as the actual trust and security boundary of the app.

5. Odds Model: Parimutuel
I went with a parimutuel model (think horse racing) instead of fixed odds:
* Odds shift dynamically based on the proportion of bets on each outcome.
* 100% of the pool goes to the winners (no "house edge"), keeping the math completely transparent.
* The formula is simple: payout = (your_bet / winning_pool) × total_pool.
* This guarantees money conservation: funds are never magically created or destroyed out of nowhere.

6. Real-Time: Polling Instead of WebSockets
I built a custom 5-second polling hook (`usePolling`) instead of using WebSockets or SSE. This perfectly hits the "updates within seconds" requirement but with zero infrastructure overhead. No connection management, no reconnection logic, and no messy server-side state.


#### Challenges:

1. Payout Distribution & Edge Cases
Getting the resolution math bulletproof for every weird scenario was definitely the hardest part:
* No bets on the winning outcome? -> Everyone gets refunded so money isn't stuck.
* Single winner? -> They take the whole pool.
* Multiple winners? -> Payouts are distributed proportionally based on their initial stake.
* Money conservation -> SUM(balances) + SUM(pending_bets) absolutely must equal the initial total at all times.
To prevent inconsistent states (like the server crashing halfway through a payout), every single resolve/archive operation runs strictly inside a database transaction. If one step fails, the whole thing rolls back.

2. Real-Time Balance Sync
When you place a bet, your balance should drop instantly in the navbar. When an admin resolves a market, winners need to see their money within seconds. Keeping this in sync across the navbar, profile, and betting form was tricky.
I solved this by hooking up my `usePolling` hook (which hits `/api/auth/me` every 5 secs) to a React Context. This way, every single component always has the exact, up-to-date balance.

3. Adapting to the Starter Codebase
Jumping into an existing codebase with its own established patterns (Elysia's `.derive()` middleware, Drizzle's query builder, TanStack Router's file structure) took a minute to get used to. I made sure to study the existing code first to understand the patterns before adding new features. Then I just stuck to those same conventions everywhere to keep the codebase clean and maintainable.