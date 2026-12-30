import { QueryClient, type Query } from "@tanstack/react-query";

import { ApiError, NetworkError } from "@/api/errors";

declare module "@tanstack/react-query" {
  interface Register {
    queryMeta: {
      // Whether to keep the query's data on the device. True by default.
      persist?: boolean | ((data: unknown) => boolean);
    };
  }
}

// Also the gcTime, or a restored query would be garbage collected before
// anything uses it.
export const cacheMaxAge = 7 * 24 * 60 * 60 * 1000;

const staleTime = 30 * 1000;

const maxRetries = 2;

// Longer than a snackbar stays up, so that several queries failing at once
// (the API down) show one "Couldn't refresh", not a queue of them.
const refreshErrorThrottleMs = 10 * 1000;

// A timeout isn't retried: each attempt would wait the full timeout again,
// keeping a first load on its spinner for most of a minute.
export const shouldRetry = (failureCount: number, error: unknown): boolean => {
  if (failureCount >= maxRetries) {
    return false;
  }
  if (error instanceof NetworkError) {
    return !error.timedOut;
  }
  return error instanceof ApiError && error.status >= 500;
};

// TanStack Query's default persists only status "success". A failed refresh
// keeps its data but has status "error", so with the default it would delete
// that data from storage, leaving nothing for the next cold start offline.
export const shouldPersistQuery = (query: Query): boolean => {
  const { data } = query.state;
  if (data === undefined) {
    return false;
  }
  const persist = query.meta?.persist ?? true;
  return typeof persist === "function" ? persist(data) : persist;
};

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { staleTime, gcTime: cacheMaxAge, retry: shouldRetry },
      mutations: {
        // TanStack Query doesn't retry mutations by default.
        retry: shouldRetry,
        // The default pauses mutations while offline and sends them later. The
        // app doesn't support offline writes, so they fail instead.
        networkMode: "always",
      },
    },
  });

// Only for queries that still have data to show: with nothing cached, the
// screen shows ErrorState itself. A 403 or 404 is left to the feature that
// owns the path (see onForbiddenOrNotFound), as it can mean lost access.
export const subscribeToRefreshErrors = (
  queryClient: QueryClient,
  onRefreshError: () => void,
) => {
  let lastRefreshErrorAt = -Infinity;

  return queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== "updated" || event.action.type !== "error") {
      return;
    }
    if (event.query.state.data === undefined) {
      return;
    }
    const error: unknown = event.action.error;
    if (
      error instanceof ApiError &&
      (error.status === 403 || error.status === 404)
    ) {
      return;
    }
    const now = Date.now();
    if (now - lastRefreshErrorAt < refreshErrorThrottleMs) {
      return;
    }
    lastRefreshErrorAt = now;
    onRefreshError();
  });
};
