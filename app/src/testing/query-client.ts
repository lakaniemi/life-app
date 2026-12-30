import { QueryClient } from "@tanstack/react-query";

// No retries, so a failure shows at once, and no garbage collection, whose
// timers would keep Jest from exiting.
export const createTestQueryClient = () =>
  // eslint-disable-next-line no-restricted-syntax -- the render helpers get their client here
  new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
