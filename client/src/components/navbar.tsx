import { useState, useCallback } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";
import { api } from "@/lib/api";
import { usePolling } from "@/lib/usePolling";
import { Button } from "@/components/ui/button";

// Sticky top navigation bar with live balance polling and logout
export function Navbar() {
  const navigate = useNavigate();
  const { isAuthenticated, user, login, logout } = useAuth();
  const [balance, setBalance] = useState<number | null>(null);

  // CQ3 + UX10: Poll balance and sync with auth context so profile stays updated
  const fetchBalance = useCallback(
    async (_showLoading: boolean) => {
      if (!isAuthenticated) return;
      try {
        const me = await api.me();
        setBalance(me.balance);
        if (user) {
          login({ ...user, balance: me.balance, totalWinnings: me.totalWinnings });
        }
      } catch {
        // silently fail on polling errors
      }
    },
    [isAuthenticated, user?.id],
  );

  usePolling(fetchBalance, [isAuthenticated, user?.id], 5000);

  const handleLogout = () => {
    logout();
    navigate({ to: "/" });
  };

  return (
    <nav className="sticky top-0 z-50 border-b border-gray-200/80 bg-white/90 backdrop-blur-md shadow-sm">
      <div className="max-w-7xl mx-auto flex items-center justify-between h-14 px-4">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-1.5 font-bold text-lg tracking-tight hover:opacity-90 transition-opacity">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-5 text-blue-600">
              <path d="M3 3v18h18" /><path d="M7 16l4-8 4 4 4-8" />
            </svg>
            <span className="bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">PredictMarket</span>
          </Link>
          <Link
            to="/"
            className="text-sm text-gray-600 hover:text-gray-900 transition-colors"
          >
            Markets
          </Link>
          <Link
            to="/leaderboard"
            className="text-sm text-gray-600 hover:text-gray-900 transition-colors"
          >
            Leaderboard
          </Link>
        </div>

        <div className="flex items-center gap-4">
          {isAuthenticated && user ? (
            <>
              <div className="flex items-center gap-3 text-sm">
                <span className="font-semibold text-green-700 bg-green-50 border border-green-200/60 px-2.5 py-0.5 rounded-full text-xs">
                  ${(balance ?? user.balance).toFixed(2)}
                </span>
                <Link
                  to="/profile"
                  className="text-gray-700 hover:text-gray-900 transition-colors"
                >
                  {user.username}
                </Link>
                {user.role === "admin" && (
                  <span className="text-xs bg-gradient-to-r from-blue-500 to-indigo-500 text-white px-2 py-0.5 rounded-full font-medium shadow-sm">
                    Admin
                  </span>
                )}
              </div>
              <Button variant="outline" size="sm" onClick={handleLogout}>
                Logout
              </Button>
            </>
          ) : (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => navigate({ to: "/auth/login" })}>
                Login
              </Button>
              <Button size="sm" onClick={() => navigate({ to: "/auth/register" })}>
                Register
              </Button>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}
