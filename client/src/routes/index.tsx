import { useState, useCallback } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";
import { api, PaginatedMarkets } from "@/lib/api";
import { usePolling } from "@/lib/usePolling";
import { Button } from "@/components/ui/button";
import { MarketCard } from "@/components/market-card";
import { Pagination } from "@/components/pagination";
import { Card, CardContent } from "@/components/ui/card";

type StatusTab = "active" | "resolved" | "archived";

const SORT_LABELS: Record<string, Record<string, string>> = {
  date:         { asc: "Oldest first",        desc: "Newest first" },
  closes:       { asc: "Closing soonest",     desc: "Closing latest" },
  pool:         { asc: "Smallest pool",       desc: "Largest pool" },
  participants: { asc: "Fewest participants",  desc: "Most participants" },
};

function DashboardPage() {
  const { isAuthenticated, isLoading: authLoading, user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<PaginatedMarkets | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusTab>("active");
  const [sort, setSort] = useState("date");
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  const loadMarkets = useCallback(
    async (showLoading: boolean) => {
      if (showLoading) setIsLoading(true);
      try {
        setError(null);
        const result = await api.listMarkets({ status, sort, order, page });
        setData(result);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load markets");
      } finally {
        if (showLoading) setIsLoading(false);
      }
    },
    [status, sort, order, page],
  );

  usePolling(loadMarkets, [status, sort, order, page]);

  const handleStatusChange = (newStatus: StatusTab) => {
    setStatus(newStatus);
    setPage(1);
  };

  const handleSortChange = (newSort: string) => {
    setSort(newSort);
    if (newSort === "closes") setOrder("asc");
    else setOrder("desc");
    setPage(1);
  };

  if (authLoading) return null;

  const markets = data?.markets ?? [];

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-blue-50/30">
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-gray-900 to-gray-600 bg-clip-text text-transparent">Markets</h1>
            <p className="text-gray-500 mt-1">
              {isAuthenticated ? `Welcome back, ${user?.username}!` : "Browse prediction markets."}
            </p>
          </div>
          {/* F1: Any authenticated user can create markets */}
          {isAuthenticated && (
            <Button onClick={() => navigate({ to: "/markets/new" })}>+ Create Market</Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 mb-6">
          {/* F2: Status tabs visible for everyone */}
          <div className="flex rounded-lg border bg-white overflow-hidden">
            {(["active", "resolved", "archived"] as StatusTab[]).map((s) => (
              <button
                key={s}
                onClick={() => handleStatusChange(s)}
                className={`px-4 py-2 text-sm font-medium transition-all capitalize ${
                  status === s
                    ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm"
                    : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {/* Sort */}
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Sort:</span>
            <select
              value={sort}
              onChange={(e) => handleSortChange(e.target.value)}
              className="text-sm border rounded-md px-2 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="date">Date Created</option>
              <option value="closes">Closing Date</option>
              <option value="pool">Pool Size</option>
              <option value="participants">Participants</option>
            </select>
            {/* UX7: Descriptive sort order label */}
            <button
              onClick={() => { setOrder((o) => o === "asc" ? "desc" : "asc"); setPage(1); }}
              className="text-sm border rounded-md px-2 py-1.5 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
              title={SORT_LABELS[sort]?.[order] || ""}
            >
              {order === "asc" ? "↑" : "↓"}
              <span className="ml-1 hidden sm:inline text-xs text-muted-foreground">
                {SORT_LABELS[sort]?.[order] || ""}
              </span>
            </button>
          </div>

          {data && (
            <span className="text-sm text-muted-foreground ml-auto">
              {data.total} market{data.total !== 1 ? "s" : ""}
            </span>
          )}
        </div>

        {/* Error */}
        {error && (
          <div className="rounded-md bg-destructive/10 border border-destructive/20 px-4 py-3 text-sm text-destructive mb-6">
            {error}
          </div>
        )}

        {/* Loading */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <Card key={i}>
                <CardContent className="py-12 flex items-center justify-center">
                  <div className="animate-pulse text-muted-foreground text-sm">Loading...</div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : markets.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-16 gap-4">
              <p className="text-muted-foreground text-lg">
                {status === "active"
                  ? "No active markets yet."
                  : status === "resolved"
                    ? "No resolved markets yet."
                    : "No archived markets."}
              </p>
              {/* F1: Any authenticated user can create from empty state */}
              {status === "active" && isAuthenticated && (
                <Button onClick={() => navigate({ to: "/markets/new" })}>
                  Create Market
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {markets.map((market) => (
                <MarketCard
                  key={market.id}
                  market={market}
                  currentUser={user}
                  onAdminAction={() => loadMarkets(false)}
                />
              ))}
            </div>
            {data && (
              <Pagination
                page={data.page}
                totalPages={data.totalPages}
                onPageChange={setPage}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

export const Route = createFileRoute("/")({
  component: DashboardPage,
});
