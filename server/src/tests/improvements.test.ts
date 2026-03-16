import { describe, it, expect, beforeAll } from "bun:test";
import {
  validateNoDuplicateOutcomes,
  isValidEmail,
} from "../lib/validation";

const BASE = "http://localhost:4001";

async function api(
  path: string,
  options: { method?: string; body?: unknown; token?: string } = {},
) {
  const res = await fetch(`${BASE}${path}`, {
    method: options.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

async function loginAdmin() {
  const r = await api("/api/auth/login", {
    method: "POST",
    body: { identifier: "admin@example.com", password: "admin123" },
  });
  return r.data.token;
}

// ---------------------------------------------------------------------------
// Unit tests: validation
// ---------------------------------------------------------------------------

describe("Improvements: Validation", () => {
  describe("isValidEmail", () => {
    it("accepts valid email", () => {
      expect(isValidEmail("user@example.com")).toBe(true);
      expect(isValidEmail("a@b.co")).toBe(true);
    });

    it("rejects invalid email", () => {
      expect(isValidEmail("")).toBe(false);
      expect(isValidEmail("no-at")).toBe(false);
      expect(isValidEmail("@nodomain.com")).toBe(false);
      expect(isValidEmail("user@")).toBe(false);
    });
  });

  describe("validateNoDuplicateOutcomes", () => {
    it("allows unique outcomes", () => {
      expect(validateNoDuplicateOutcomes(["Yes", "No"])).toEqual([]);
      expect(validateNoDuplicateOutcomes(["A", "B", "C"])).toEqual([]);
    });

    it("rejects exact duplicates", () => {
      const err = validateNoDuplicateOutcomes(["Yes", "Yes"]);
      expect(err.length).toBe(1);
      expect(err[0].field).toBe("outcomes");
      expect(err[0].message).toContain("Duplicate");
    });

    it("rejects case-insensitive duplicates", () => {
      const err = validateNoDuplicateOutcomes(["Yes", "yes"]);
      expect(err.length).toBe(1);
      expect(err[0].message).toContain("Duplicate");
    });

    it("ignores empty strings", () => {
      expect(validateNoDuplicateOutcomes(["", ""])).toEqual([]);
    });
  });
});

// ---------------------------------------------------------------------------
// API tests: duplicate outcomes
// ---------------------------------------------------------------------------

describe("Improvements: Duplicate Outcomes", () => {
  let adminToken: string;

  beforeAll(async () => {
    adminToken = await loginAdmin();
  });

  it("rejects market creation with duplicate outcomes", async () => {
    const { status, data } = await api("/api/markets", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Test duplicate outcomes",
        outcomes: ["Yes", "Yes"],
      },
    });
    expect(status).toBe(400);
    expect(data.error).toBeDefined();
    expect(data.error).toContain("Duplicate");
  });

  it("rejects market creation with case-insensitive duplicate outcomes", async () => {
    const { status, data } = await api("/api/markets", {
      method: "POST",
      token: adminToken,
      body: {
        title: "Test case duplicate outcomes",
        outcomes: ["Yes", "yes", "NO", "No"],
      },
    });
    expect(status).toBe(400);
    expect(data.error).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// API tests: invalid market ID
// ---------------------------------------------------------------------------

describe("Improvements: Invalid Market ID", () => {
  it("returns 404 or 400 for non-numeric market ID", async () => {
    const { status } = await api("/api/markets/abc");
    expect([400, 404]).toContain(status);
  });

  it("returns 404 for negative market ID", async () => {
    const { status } = await api("/api/markets/-1");
    expect(status).toBe(404);
  });
});

// ---------------------------------------------------------------------------
// API tests: DB-level pagination
// ---------------------------------------------------------------------------

describe("Improvements: DB Pagination", () => {
  it("leaderboard page 2 returns different users than page 1", async () => {
    const p1 = await api("/api/leaderboard?page=1");
    const p2 = await api("/api/leaderboard?page=2");

    expect(p1.status).toBe(200);
    expect(p2.status).toBe(200);
    expect(p1.data.users.length).toBeGreaterThan(0);

    if (p2.data.users.length > 0) {
      const ids1 = p1.data.users.map((u: { id: number }) => u.id);
      const ids2 = p2.data.users.map((u: { id: number }) => u.id);
      expect(ids1).not.toEqual(ids2);
    }
  });

  it("markets with sort=date use DB pagination (page 2 differs from page 1)", async () => {
    const p1 = await api("/api/markets?status=active&sort=date&order=desc&page=1");
    const p2 = await api("/api/markets?status=active&sort=date&order=desc&page=2");

    expect(p1.status).toBe(200);
    expect(p2.status).toBe(200);

    if (p1.data.totalPages >= 2) {
      const ids1 = p1.data.markets.map((m: { id: number }) => m.id);
      const ids2 = p2.data.markets.map((m: { id: number }) => m.id);
      expect(ids1).not.toEqual(ids2);
    }
  });
});
