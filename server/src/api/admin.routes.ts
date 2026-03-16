import { Elysia, t } from "elysia";
import { authMiddleware } from "../middleware/auth.middleware";
import { handleResolveMarket, handleArchiveMarket } from "./admin.handlers";

export const adminRoutes = new Elysia({ prefix: "/api/admin" })
  .use(authMiddleware)
  .guard(
    {
      beforeHandle(context: any) {
        const { user, set } = context;
        if (!user || user.role !== "admin") {
          set.status = 403;
          return { error: "Forbidden" };
        }
      },
    },
    (app) =>
      app
        .post("/markets/:id/resolve", handleResolveMarket, {
          params: t.Object({ id: t.Numeric() }),
          body: t.Object({ resolvedOutcomeId: t.Number() }),
        })
        .post("/markets/:id/archive", handleArchiveMarket, {
          params: t.Object({ id: t.Numeric() }),
        }),
  );
