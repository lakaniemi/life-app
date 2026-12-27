import { QueryClient } from "@tanstack/react-query";

// No retries, so a failure shows at once, and no garbage collection, whose
// timers would keep Jest from exiting.
export const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
