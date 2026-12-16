import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react-native";
import type { ReactElement } from "react";

// No retries, so a failure shows at once, and no garbage collection, whose
// timers would keep Jest from exiting.
export const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });

// Renders with a real query client of its own, so tests don't share a cache.
// Pass one to start with cached data.
export const renderWithQueryClient = (
  ui: ReactElement,
  queryClient = createTestQueryClient(),
) =>
  render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
