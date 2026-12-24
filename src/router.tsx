import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
export function getRouter() {
  const client = new QueryClient();
  return createRouter({
    routeTree,
    trailingSlash: "always",
    // biome-ignore lint/correctness/noComponentHookFactories: Start creates one provider per router to isolate the query cache.
    Wrap: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}
declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
