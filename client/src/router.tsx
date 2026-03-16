import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

// Build and return the TanStack Router instance with the auto-generated route tree
export const getRouter = () => {
  const router = createRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  return router;
};
