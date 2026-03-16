import { Elysia, t } from "elysia";
import { authMiddleware } from "../middleware/auth.middleware";
import { handleGetMyBets, handleGetLeaderboard, handleGenerateApiKey } from "./users.handlers";

export const usersRoutes = new Elysia({ prefix: "/api" })
  .use(authMiddleware)
  .get("/leaderboard", handleGetLeaderboard, {
    query: t.Object({ page: t.Optional(t.String()) }),
  })
  .guard(
    {
      beforeHandle(context: any) {
        const { user, set } = context;
        if (!user) {
          set.status = 401;
          return { error: "Unauthorized" };
        }
      },
    },
    (app) =>
      app
        .get("/users/me/bets", handleGetMyBets, {
          query: t.Object({
            status: t.Optional(t.String()),
            page: t.Optional(t.String()),
          }),
        })
        .post("/users/me/api-key", handleGenerateApiKey, {
          beforeHandle(context: any) {
            const { isApiKeyAuth, set } = context;
            if (isApiKeyAuth) {
              set.status = 401;
              return { error: "Unauthorized" };
            }
          },
        }),
  );
