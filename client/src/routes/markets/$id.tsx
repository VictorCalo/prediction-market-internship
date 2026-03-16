import { useState, useCallback } from "react";
import { useParams, useNavigate, createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";
import { api, Market } from "@/lib/api";
import { usePolling } from "@/lib/usePolling";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { StatusBadge, ClosingDateBadge } from "@/components/market-card";

// Market detail page with live odds polling, outcome selection, bet placement, and admin actions
function MarketDetailPage() {
  const { id } = useParams({ from: "/markets/$id" });
  const navigate = useNavigate();
  const { isAuthenticated, user, login } = useAuth();
  const [market, setMarket] = useState<Market | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedOutcomeId, setSelectedOutcomeId] = useState<number | null>(null);
  const [betAmount, setBetAmount] = useState("");
  const [betError, setBetError] = useState<string | null>(null);
  const [isBetting, setIsBetting] = useState(false);
  const [betSuccess, setBetSuccess] = useState(false);
  // F7: Admin action state
  const [showResolveDialog, setShowResolveDialog] = useState(false);
  const [resolveOutcomeId, setResolveOutcomeId] = useState<number | null>(null);
  const [isResolving, setIsResolving] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);

  const marketId = parseInt(id, 10);
  const isInvalidId = isNaN(marketId) || marketId < 1;

  // Fetch market data; pass showLoading=true only on initial mount to avoid flicker
  const loadMarket = useCallback(
    async (showLoading: boolean) => {
      if (showLoading) setIsLoading(true);
      try {
        const data = await api.getMarket(marketId);
        setMarket(data);
        setSelectedOutcomeId((prev) => prev ?? (data.outcomes[0]?.id ?? null));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load market details");
      } finally {
        if (showLoading) setIsLoading(false);
      }
    },
    [marketId],
  );

  // CQ3: use the shared polling hook
  usePolling(loadMarket, [marketId], isInvalidId ? 999999 : 5000);

  // Validate the bet input, submit it, then refresh market odds and user balance
  const handlePlaceBet = async () => {
    setBetError(null);
    setBetSuccess(false);

    if (!selectedOutcomeId) {
      setBetError("Please select an outcome");
      return;
    }
    const amount = parseFloat(betAmount);
    if (!betAmount || isNaN(amount) || amount <= 0) {
      setBetError("Please enter a valid positive amount");
      return;
    }
    if (amount > (user?.balance ?? 0)) {
      setBetError("Insufficient balance");
      return;
    }

    try {
      setIsBetting(true);
      await api.placeBet(marketId, selectedOutcomeId, amount);
      setBetAmount("");
      setBetSuccess(true);
      // UX3: Auto-hide success after 3 seconds
      setTimeout(() => setBetSuccess(false), 3000);
      const [updatedMarket, freshUser] = await Promise.all([
        api.getMarket(marketId),
        api.me(),
      ]);
      setMarket(updatedMarket);
      if (user) {
        login({ ...user, ...freshUser });
      }
    } catch (err) {
      setBetError(err instanceof Error ? err.message : "Failed to place bet");
    } finally {
      setIsBetting(false);
    }
  };

  // F7: Admin resolve handler
  const handleResolve = async () => {
    if (!resolveOutcomeId) return;
    try {
      setIsResolving(true);
      await api.resolveMarket(marketId, resolveOutcomeId);
      setShowResolveDialog(false);
      await loadMarket(false);
    } catch (err) {
      setBetError(err instanceof Error ? err.message : "Failed to resolve market");
    } finally {
      setIsResolving(false);
    }
  };

  // F7: Admin archive handler
  const handleArchive = async () => {
    if (!confirm("Are you sure you want to archive this market? All bets will be refunded.")) return;
    try {
      setIsArchiving(true);
      await api.archiveMarket(marketId);
      await loadMarket(false);
    } catch (err) {
      setBetError(err instanceof Error ? err.message : "Failed to archive market");
    } finally {
      setIsArchiving(false);
    }
  };

  if (isInvalidId) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 gap-4">
            <p className="text-destructive">Invalid market ID</p>
            <Button onClick={() => navigate({ to: "/" })}>Back to Markets</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground animate-pulse">Loading market...</p>
      </div>
    );
  }

  if (error && !market) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 gap-4">
            <p className="text-destructive">{error || "Market not found"}</p>
            <Button onClick={() => navigate({ to: "/" })}>Back to Markets</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!market) return null;

  const isAdmin = user?.role === "admin";

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-blue-50/30 py-8">
      <div className="max-w-3xl mx-auto px-4 space-y-6">
        <Button variant="outline" onClick={() => navigate({ to: "/" })}>
          ← Back to Markets
        </Button>

        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <h1 className="text-2xl font-bold">{market.title}</h1>
                {market.description && (
                  <p className="text-muted-foreground mt-2">{market.description}</p>
                )}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-sm text-muted-foreground">
                  <span>By: {market.creator || "Unknown"}</span>
                  <span>·</span>
                  <span>{market.participants} participant{market.participants !== 1 ? "s" : ""}</span>
                  <span>·</span>
                  <span>Pool: ${market.totalMarketBets.toFixed(2)}</span>
                  {market.closesAt && market.status === "active" && (
                    <><span>·</span><ClosingDateBadge closesAt={market.closesAt} status={market.status} /></>
                  )}</div>
              </div>
              <StatusBadge status={market.status} size="md" />
            </div>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Outcomes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {/* UX6: Show message when no bets exist yet */}
            {market.totalMarketBets === 0 && market.status === "active" && (
              <p className="text-sm text-muted-foreground text-center py-2">
                No bets placed yet — odds will update as bets come in.
              </p>
            )}
            {market.outcomes.map((outcome) => {
              const isWinner = market.resolvedOutcomeId === outcome.id;
              const isSelected = selectedOutcomeId === outcome.id;
              const displayOdds =
                market.totalMarketBets > 0 ? outcome.odds : (100 / market.outcomes.length);

              return (
                <div
                  key={outcome.id}
                  className={`p-4 rounded-lg border-2 transition-all cursor-pointer ${
                    isWinner
                      ? "border-green-500 bg-green-50"
                      : isSelected && market.status === "active"
                        ? "border-blue-500 bg-blue-50"
                        : "border-gray-200 hover:border-gray-300 bg-white"
                  }`}
                  onClick={() => market.status === "active" && setSelectedOutcomeId(outcome.id)}
                >
                  <div className="flex justify-between items-center mb-2">
                    <div className="flex items-center gap-2">
                      {isWinner && <span className="text-green-600 font-bold">✓ Winner</span>}
                      <span className="font-semibold">{outcome.title}</span>
                    </div>
                    <span className={`text-2xl font-bold ${isWinner ? "text-green-600" : "text-blue-600"}`}>
                      {displayOdds.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isWinner ? "bg-gradient-to-r from-green-400 to-emerald-500" : "bg-gradient-to-r from-blue-400 to-indigo-500"
                      }`}
                      style={{ width: `${displayOdds}%` }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    ${outcome.totalBets.toFixed(2)} total bets
                  </p>
                </div>
              );
            })}
          </CardContent>
        </Card>

        {market.status === "active" && (
          isAuthenticated ? (
            <Card>
              <CardHeader>
                <CardTitle>Place Your Bet</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>Selected Outcome</Label>
                  <div className="p-3 bg-gray-50 border rounded-md text-sm font-medium">
                    {market.outcomes.find((o) => o.id === selectedOutcomeId)?.title ?? "None selected"}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="betAmount">Amount ($)</Label>
                  <Input
                    id="betAmount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={user?.balance}
                    value={betAmount}
                    onChange={(e) => { setBetAmount(e.target.value); setBetError(null); setBetSuccess(false); }}
                    placeholder="Enter amount"
                    disabled={isBetting}
                  />
                  <p className="text-xs text-muted-foreground">
                    Your balance: <span className="font-medium text-green-700">${(user?.balance ?? 0).toFixed(2)}</span>
                  </p>
                </div>

                {betError && (
                  <div className="rounded-md bg-destructive/10 border border-destructive/20 px-3 py-2 text-sm text-destructive">
                    {betError}
                  </div>
                )}
                {/* UX3: Animated success with auto-dismiss */}
                {betSuccess && (
                  <div className="rounded-md bg-green-50 border border-green-200 px-3 py-2 text-sm text-green-700 flex items-center gap-2 animate-in fade-in duration-300">
                    <span className="text-lg">✓</span> Bet placed successfully!
                  </div>
                )}

                <Button
                  className="w-full"
                  onClick={handlePlaceBet}
                  disabled={isBetting || !selectedOutcomeId || !betAmount}
                >
                  {isBetting ? "Placing bet..." : "Place Bet"}
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="py-6 flex flex-col items-center gap-3 text-center">
                <p className="text-muted-foreground text-sm">
                  You need to be logged in to place a bet on this market.
                </p>
                <div className="flex gap-2">
                  <Button onClick={() => navigate({ to: "/auth/login" })}>Login</Button>
                  <Button variant="outline" onClick={() => navigate({ to: "/auth/register" })}>
                    Register
                  </Button>
                </div>
              </CardContent>
            </Card>
          )
        )}

        {/* F7: Admin actions on market detail page */}
        {isAdmin && market.status === "active" && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Admin Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {showResolveDialog ? (
                <div className="space-y-3 p-4 border rounded-lg bg-gray-50">
                  <p className="text-sm font-medium">Select the winning outcome:</p>
                  <div className="space-y-2">
                    {market.outcomes.map((o) => (
                      <button
                        key={o.id}
                        className={`w-full text-left px-3 py-2 rounded-md border text-sm transition-colors ${
                          resolveOutcomeId === o.id
                            ? "border-blue-500 bg-blue-50 text-blue-700"
                            : "border-gray-200 hover:border-gray-300"
                        }`}
                        onClick={() => setResolveOutcomeId(o.id)}
                      >
                        {o.title}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={handleResolve}
                      disabled={!resolveOutcomeId || isResolving}
                    >
                      {isResolving ? "Resolving..." : "Confirm Resolve"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowResolveDialog(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowResolveDialog(true)}
                  >
                    Resolve Market
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-destructive border-destructive/30 hover:bg-destructive/10"
                    onClick={handleArchive}
                    disabled={isArchiving}
                  >
                    {isArchiving ? "Archiving..." : "Archive Market"}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {market.status !== "active" && (
          <Card>
            <CardContent className="py-6 text-center text-muted-foreground">
              {market.status === "resolved"
                ? "This market has been resolved. No more bets accepted."
                : "This market has been archived. All bets were refunded."}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

export const Route = createFileRoute("/markets/$id")({
  component: MarketDetailPage,
});
