import { useState, useCallback, useEffect } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";
import { api, BetRecord } from "@/lib/api";
import { usePolling } from "@/lib/usePolling";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Pagination } from "@/components/pagination";

interface BetsData {
  bets: BetRecord[];
  total: number;
  page: number;
  totalPages: number;
}

// Colored pill badge for bet outcomes: pending, won, lost, or refunded
function ResultBadge({ result }: { result: BetRecord["result"] }) {
  const styles = {
    pending: "bg-yellow-100 text-yellow-800 border-yellow-200",
    won: "bg-green-100 text-green-800 border-green-200",
    lost: "bg-red-100 text-red-800 border-red-200",
    refunded: "bg-gray-100 text-gray-700 border-gray-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${styles[result]}`}
    >
      {result.charAt(0).toUpperCase() + result.slice(1)}
    </span>
  );
}

// Profile page showing user stats, paginated bet history, and API key management
function ProfilePage() {
  const { user, isAuthenticated, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [activeBets, setActiveBets] = useState<BetsData | null>(null);
  const [resolvedBets, setResolvedBets] = useState<BetsData | null>(null);
  const [activePage, setActivePage] = useState(1);
  const [resolvedPage, setResolvedPage] = useState(1);
  const [activeLoading, setActiveLoading] = useState(true);
  const [resolvedLoading, setResolvedLoading] = useState(true);
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [isGeneratingKey, setIsGeneratingKey] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [resolvedBetsError, setResolvedBetsError] = useState<string | null>(null);

  // Fetch pending bets for the current page; pass showLoading=true on initial mount
  const loadActiveBets = useCallback(
    async (showLoading = false) => {
      if (showLoading) setActiveLoading(true);
      try {
        const data = await api.getMyBets({ status: "active", page: activePage });
        setActiveBets(data);
      } catch {
        // errors are suppressed during background polling
      } finally {
        if (showLoading) setActiveLoading(false);
      }
    },
    [activePage],
  );

  usePolling(loadActiveBets, [activePage, isAuthenticated], 5000);

  // Load resolved bets (no polling, just on mount/page change)
  const loadResolvedBets = useCallback(async (_showLoading: boolean) => {
    setResolvedLoading(true);
    setResolvedBetsError(null);
    try {
      const data = await api.getMyBets({ status: "resolved", page: resolvedPage });
      setResolvedBets(data);
    } catch (err) {
      setResolvedBetsError(err instanceof Error ? err.message : "Failed to load bet history");
    } finally {
      setResolvedLoading(false);
    }
  }, [resolvedPage]);

  usePolling(loadResolvedBets, [resolvedPage, isAuthenticated], 999999);

  useEffect(() => {
    if (!isAuthenticated && !authLoading) {
      navigate({ to: "/auth/login" });
    }
  }, [isAuthenticated, authLoading, navigate]);

  // Request a new API key from the backend and display it once after generation
  const handleGenerateKey = async () => {
    setIsGeneratingKey(true);
    setKeyError(null);
    try {
      const result = await api.generateApiKey();
      setApiKey(result.key);
    } catch (err) {
      setKeyError(err instanceof Error ? err.message : "Failed to generate key");
    } finally {
      setIsGeneratingKey(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground animate-pulse">Loading...</p>
      </div>
    );
  }

  if (!isAuthenticated || !user) return null;

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4 space-y-6">
        <Card>
          <CardContent className="py-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold">@{user.username}</h1>
                <p className="text-muted-foreground text-sm mt-1">{user.email}</p>
                {user.role === "admin" && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-700 border border-purple-200 mt-1">
                    Admin
                  </span>
                )}
              </div>
              <div className="flex gap-6">
                <div className="text-center">
                  <p className="text-xs text-muted-foreground">Balance</p>
                  <p className="text-xl font-bold text-green-600">${user.balance.toFixed(2)}</p>
                </div>
                <div className="text-center">
                  <p className="text-xs text-muted-foreground">Total Winnings</p>
                  <p className="text-xl font-bold text-blue-600">${user.totalWinnings.toFixed(2)}</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Active Bets</CardTitle>
          </CardHeader>
          <CardContent>
            {activeLoading ? (
              <p className="text-muted-foreground text-sm animate-pulse">Loading bets...</p>
            ) : !activeBets || activeBets.bets.length === 0 ? (
              <p className="text-muted-foreground text-sm">You have no active bets yet.</p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="pb-2 pr-4 font-medium">Market</th>
                        <th className="pb-2 pr-4 font-medium">Outcome</th>
                        <th className="pb-2 pr-4 font-medium text-right">Amount</th>
                        <th className="pb-2 pr-4 font-medium text-right">Current Odds</th>
                        <th className="pb-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeBets.bets.map((bet) => (
                        <tr key={bet.id} className="border-b last:border-0">
                          <td className="py-3 pr-4">
                            <Link
                              to="/markets/$id"
                              params={{ id: String(bet.marketId) }}
                              className="text-blue-600 hover:underline"
                            >
                              {bet.marketTitle}
                            </Link>
                          </td>
                          <td className="py-3 pr-4">{bet.outcomeTitle}</td>
                          <td className="py-3 pr-4 text-right font-medium">
                            ${bet.amount.toFixed(2)}
                          </td>
                          <td className="py-3 pr-4 text-right">
                            {bet.currentOdds !== null ? `${bet.currentOdds}%` : "—"}
                          </td>
                          <td className="py-3">
                            <ResultBadge result={bet.result} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={activeBets.page}
                  totalPages={activeBets.totalPages}
                  onPageChange={setActivePage}
                />
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Bet History</CardTitle>
          </CardHeader>
          <CardContent>
            {resolvedBetsError && (
              <div className="rounded-md bg-destructive/10 border border-destructive/20 px-4 py-3 text-sm text-destructive mb-4">
                {resolvedBetsError}
              </div>
            )}
            {resolvedLoading ? (
              <p className="text-muted-foreground text-sm animate-pulse">Loading history...</p>
            ) : !resolvedBets || resolvedBets.bets.length === 0 ? (
              <p className="text-muted-foreground text-sm">No resolved bets yet.</p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="pb-2 pr-4 font-medium">Market</th>
                        <th className="pb-2 pr-4 font-medium">Outcome</th>
                        <th className="pb-2 pr-4 font-medium text-right">Amount</th>
                        <th className="pb-2 pr-4 font-medium text-right">Payout</th>
                        <th className="pb-2 font-medium">Result</th>
                      </tr>
                    </thead>
                    <tbody>
                      {resolvedBets.bets.map((bet) => (
                        <tr key={bet.id} className="border-b last:border-0">
                          <td className="py-3 pr-4">
                            <Link
                              to="/markets/$id"
                              params={{ id: String(bet.marketId) }}
                              className="text-blue-600 hover:underline"
                            >
                              {bet.marketTitle}
                            </Link>
                          </td>
                          <td className="py-3 pr-4">{bet.outcomeTitle}</td>
                          <td className="py-3 pr-4 text-right">${bet.amount.toFixed(2)}</td>
                          <td className="py-3 pr-4 text-right font-medium">
                            {bet.payout !== null ? `$${bet.payout.toFixed(2)}` : "—"}
                          </td>
                          <td className="py-3">
                            <ResultBadge result={bet.result} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={resolvedBets.page}
                  totalPages={resolvedBets.totalPages}
                  onPageChange={setResolvedPage}
                />
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>API Access</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {apiKey ? (
              <div className="space-y-2">
                <code className="block bg-gray-50 border rounded-md p-3 text-sm break-all font-mono">
                  {apiKey}
                </code>
                <p className="text-xs text-amber-600 font-medium">
                  ⚠ Store this key safely — it won't be shown again.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleGenerateKey}
                  disabled={isGeneratingKey}
                >
                  Regenerate Key
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">
                  Generate an API key to access the prediction markets API programmatically.
                  Use it as a Bearer token in the Authorization header.
                </p>
                {keyError && (
                  <p className="text-sm text-destructive">{keyError}</p>
                )}
                <Button size="sm" onClick={handleGenerateKey} disabled={isGeneratingKey}>
                  {isGeneratingKey ? "Generating..." : "Generate API Key"}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export const Route = createFileRoute("/profile")({
  component: ProfilePage,
});
