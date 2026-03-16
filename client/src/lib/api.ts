const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:4001";

// Shared types returned by the API
export interface UserBet {
  outcomeTitle: string;
  amount: number;
  payout: number | null;
  result: "pending" | "won" | "lost" | "refunded";
}

export interface Market {
  id: number;
  title: string;
  description?: string;
  status: "active" | "resolved" | "archived";
  createdAt?: string;
  closesAt?: string | null;
  creator?: string;
  resolvedOutcomeId?: number | null;
  outcomes: MarketOutcome[];
  totalMarketBets: number;
  participants: number;
  userBet?: UserBet;
}

export interface PaginatedMarkets {
  markets: Market[];
  total: number;
  page: number;
  totalPages: number;
}

export interface MarketOutcome {
  id: number;
  title: string;
  odds: number;
  totalBets: number;
}

export interface User {
  id: number;
  username: string;
  email: string;
  role: "user" | "admin";
  balance: number;
  totalWinnings: number;
  token: string;
}

export interface Bet {
  id: number;
  userId: number;
  marketId: number;
  outcomeId: number;
  amount: number;
  createdAt: string;
}

export interface BetRecord {
  id: number;
  marketId: number;
  marketTitle: string;
  marketStatus: string;
  outcomeId: number;
  outcomeTitle: string;
  amount: number;
  payout: number | null;
  currentOdds: number | null;
  result: "pending" | "won" | "lost" | "refunded";
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  id: number;
  username: string;
  totalWinnings: number;
}

// HTTP client that wraps all backend endpoints with auth header injection
class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  private getAuthHeader(): Record<string, string> {
    const token = localStorage.getItem("auth_token");
    if (!token) return {};
    return { Authorization: `Bearer ${token}` };
  }

  private async request<T = unknown>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    const headers = {
      "Content-Type": "application/json",
      ...this.getAuthHeader(),
      ...options.headers,
    };

    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (response.status === 401) {
      localStorage.removeItem("auth_token");
      localStorage.removeItem("auth_user");
      if (typeof window !== "undefined") {
        window.location.href = "/auth/login";
      }
      throw new Error("Session expired");
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || `API Error: ${response.status}`);
    }

    return (data ?? {}) as T;
  }

  // Authentication endpoints
  async register(username: string, email: string, password: string): Promise<User> {
    return this.request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ username, email, password }),
    });
  }

  async login(identifier: string, password: string): Promise<User> {
    return this.request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier, password }),
    });
  }

  async me(): Promise<Omit<User, "token">> {
    return this.request("/api/auth/me");
  }

  // Market listing, detail, and creation endpoints
  async listMarkets(params: {
    status?: string;
    sort?: string;
    order?: string;
    page?: number;
  } = {}): Promise<PaginatedMarkets> {
    const qs = new URLSearchParams(
      Object.entries(params)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, String(v)]),
    ).toString();
    return this.request(`/api/markets?${qs}`);
  }

  async getMarket(id: number): Promise<Market> {
    return this.request(`/api/markets/${id}`);
  }

  async createMarket(
    title: string,
    description: string,
    outcomes: string[],
    closesAt?: string,
  ): Promise<Market> {
    return this.request("/api/markets", {
      method: "POST",
      body: JSON.stringify({ title, description, outcomes, closesAt: closesAt || undefined }),
    });
  }

  // Bet placement endpoint
  async placeBet(marketId: number, outcomeId: number, amount: number): Promise<Bet> {
    return this.request(`/api/markets/${marketId}/bets`, {
      method: "POST",
      body: JSON.stringify({ outcomeId, amount }),
    });
  }

  // Admin-only market resolution and archiving endpoints
  async resolveMarket(marketId: number, resolvedOutcomeId: number): Promise<{ success: boolean }> {
    return this.request(`/api/admin/markets/${marketId}/resolve`, {
      method: "POST",
      body: JSON.stringify({ resolvedOutcomeId }),
    });
  }

  async archiveMarket(marketId: number): Promise<{ success: boolean }> {
    return this.request(`/api/admin/markets/${marketId}/archive`, {
      method: "POST",
    });
  }

  // User-specific endpoints: bet history, leaderboard, and API key generation
  async getMyBets(params: { status?: string; page?: number } = {}): Promise<{
    bets: BetRecord[];
    total: number;
    page: number;
    totalPages: number;
  }> {
    const qs = new URLSearchParams(
      Object.entries(params)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, String(v)]),
    ).toString();
    return this.request(`/api/users/me/bets?${qs}`);
  }

  async getLeaderboard(page?: number): Promise<{
    users: LeaderboardEntry[];
    total: number;
    page: number;
    totalPages: number;
  }> {
    return this.request(`/api/leaderboard?page=${page ?? 1}`);
  }

  async generateApiKey(): Promise<{ key: string }> {
    return this.request("/api/users/me/api-key", { method: "POST" });
  }
}

export const api = new ApiClient(API_BASE_URL);
