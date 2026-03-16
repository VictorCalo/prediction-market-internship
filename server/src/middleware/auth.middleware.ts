import { Elysia } from "elysia";
import { getUserById } from "../lib/auth";
import db from "../db";
import { apiKeysTable } from "../db/schema";
import { eq } from "drizzle-orm";

// Reads the Authorization header and attaches the resolved user to every request context
export const authMiddleware = new Elysia({ name: "auth-middleware" })
  .derive(async (context: any) => {
    const { headers, jwt } = context;
    const authHeader = headers["authorization"];
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return { user: null, isApiKeyAuth: false };
    }

    const token = authHeader.substring(7);

    // API key path: tokens starting with pm_ are looked up in the api_keys table
    if (token.startsWith("pm_")) {
      const apiKey = await db.query.apiKeysTable.findFirst({
        where: eq(apiKeysTable.key, token),
        with: { user: true },
      });
      if (!apiKey) {
        return { user: null, isApiKeyAuth: true };
      }
      return { user: apiKey.user, isApiKeyAuth: true };
    }

    // JWT path: verify the token and load the user from the database
    const payload = await jwt.verify(token);
    if (!payload) {
      return { user: null, isApiKeyAuth: false };
    }

    const user = await getUserById(payload.userId);
    return { user, isApiKeyAuth: false };
  })
  .onBeforeHandle((context: any) => {
    const { user, isApiKeyAuth, set } = context;
    // Reject a recognised-but-invalid API key before any route handler runs
    if (isApiKeyAuth && !user) {
      set.status = 401;
      return { error: "Unauthorized" };
    }
  })
  .as("scoped");

