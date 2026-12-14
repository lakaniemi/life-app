import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react-native";

import { createExternalStore, useExternalStore } from "@/lib/external-store";
import { OfflineBanner } from "@/ui/offline-banner";

const bannerText = "Offline · showing cached data";

// No garbage collection, whose timers would keep Jest from exiting.
const queryClient = new QueryClient({
  defaultOptions: { queries: { gcTime: Infinity } },
});

const renderBanner = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <OfflineBanner />
    </QueryClientProvider>,
  );

// Adds a query to the cache while it renders, as a component's first useQuery
// does.
const newQueryShown = createExternalStore(false);
const NewQuery = () => {
  const client = useQueryClient();
  if (useExternalStore(newQueryShown)) {
    client.getQueryCache().build(client, { queryKey: ["new"] });
  }
  return null;
};

afterEach(() => {
  onlineManager.setOnline(true);
  queryClient.clear();
  newQueryShown.set(false);
  jest.restoreAllMocks();
});

describe("OfflineBanner", () => {
  test("is hidden while online", async () => {
    queryClient.setQueryData(["item"], "cached");

    await renderBanner();

    expect(screen.queryByText(bannerText)).not.toBeOnTheScreen();
  });

  test("shows while offline and hides when the connection returns", async () => {
    queryClient.setQueryData(["item"], "cached");
    await renderBanner();

    await act(() => onlineManager.setOnline(false));
    expect(screen.getByText(bannerText)).toBeOnTheScreen();

    await act(() => onlineManager.setOnline(true));
    expect(screen.queryByText(bannerText)).not.toBeOnTheScreen();
  });

  test("doesn't count a query that opts out of persistence as cached data", async () => {
    await queryClient.fetchQuery({
      queryKey: ["session-only"],
      queryFn: () => "data",
      meta: { persist: false },
    });
    await renderBanner();

    await act(() => onlineManager.setOnline(false));

    expect(screen.queryByText(bannerText)).not.toBeOnTheScreen();
  });

  test("is hidden while offline with nothing cached, and shows once data arrives", async () => {
    await renderBanner();

    await act(() => onlineManager.setOnline(false));
    expect(screen.queryByText(bannerText)).not.toBeOnTheScreen();

    await act(() => queryClient.setQueryData(["item"], "cached"));
    expect(await screen.findByText(bannerText)).toBeOnTheScreen();
  });

  // As on sign-out: the cache is cleared, and before the banner re-renders,
  // another component creates its query again.
  test("doesn't update while another component creates a query", async () => {
    const consoleError = jest.spyOn(console, "error");
    queryClient.setQueryData(["item"], "cached");
    await render(
      <QueryClientProvider client={queryClient}>
        <NewQuery />
        <OfflineBanner />
      </QueryClientProvider>,
    );

    await act(() => {
      queryClient.clear();
      newQueryShown.set(true);
    });

    expect(consoleError).not.toHaveBeenCalled();
  });
});
