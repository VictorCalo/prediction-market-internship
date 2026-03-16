import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";
import { api, LeaderboardEntry } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Pagination } from "@/components/pagination";

interface LeaderboardData {
  users: LeaderboardEntry[];
  total: number;
  page: number;
  totalPages: number;
}

const RANK_MEDALS: Record<number, string> = {
  1: "🥇",
  2: "🥈",
  3: "🥉",
};

function LeaderboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [page, setPage] = useState(1);

  useEffect(() => {
    setIsLoading(true);
    api
      .getLeaderboard(page)
      .then((d) => setData(d))
      .finally(() => setIsLoading(false));
  }, [page]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-blue-50/30 py-8">
      <div className="max-w-2xl mx-auto px-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl bg-gradient-to-r from-gray-900 to-gray-600 bg-clip-text text-transparent">Leaderboard</CardTitle>
            <p className="text-sm text-muted-foreground">Top earners ranked by total winnings</p>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-muted-foreground text-sm animate-pulse py-8 text-center">
                Loading leaderboard...
              </p>
            ) : !data || data.users.length === 0 ? (
              <p className="text-muted-foreground text-sm py-8 text-center">
                No winners yet — be the first to win a market!
              </p>
            ) : (
              <>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="pb-3 pr-4 font-medium w-12">Rank</th>
                      <th className="pb-3 pr-4 font-medium">Player</th>
                      <th className="pb-3 font-medium text-right">Total Winnings</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.users.map((entry) => {
                      const isCurrentUser = user?.id === entry.id;
                      return (
                        <tr
                          key={entry.id}
                          className={`border-b last:border-0 transition-colors hover:bg-gray-50/50 ${
                            isCurrentUser ? "bg-blue-50/60" : 
                            entry.rank === 1 ? "bg-yellow-50/40" :
                            entry.rank === 2 ? "bg-gray-50/60" :
                            entry.rank === 3 ? "bg-orange-50/30" : ""
                          }`}
                        >
                          <td className="py-3 pr-4 font-bold">
                            {RANK_MEDALS[entry.rank] ?? `#${entry.rank}`}
                          </td>
                          <td className="py-3 pr-4">
                            <span className={isCurrentUser ? "font-semibold text-blue-700" : ""}>
                              {entry.username}
                            </span>
                            {isCurrentUser && (
                              <span className="ml-2 text-xs text-blue-500">(you)</span>
                            )}
                          </td>
                          <td className="py-3 text-right font-semibold text-green-600">
                            ${entry.totalWinnings.toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <Pagination
                  page={data.page}
                  totalPages={data.totalPages}
                  onPageChange={setPage}
                />
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export const Route = createFileRoute("/leaderboard")({
  component: LeaderboardPage,
});
