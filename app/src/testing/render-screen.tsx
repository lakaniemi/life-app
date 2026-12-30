import { QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react-native";
import type { ReactElement, ReactNode } from "react";

import { TestPaperProvider } from "@/testing/paper-provider";
import { createTestQueryClient } from "@/testing/query-client";
import { SnackbarProvider } from "@/ui/snackbar";

type TestQueryClient = ReturnType<typeof createTestQueryClient>;

type RenderScreenOptions = {
  // To start with cached data. Otherwise each render gets an empty cache.
  queryClient?: TestQueryClient;
};

type TestProvidersProps = {
  queryClient: TestQueryClient;
  children: ReactNode;
};

// The providers every screen has in the app. Used directly only by a test that
// renders a route tree, as its layout.
export const TestProviders = ({
  queryClient,
  children,
}: TestProvidersProps) => (
  <QueryClientProvider client={queryClient}>
    <TestPaperProvider>
      <SnackbarProvider>{children}</SnackbarProvider>
    </TestPaperProvider>
  </QueryClientProvider>
);

const providersWith = (queryClient: TestQueryClient) => {
  const Providers = ({ children }: { children: ReactNode }) => (
    <TestProviders queryClient={queryClient}>{children}</TestProviders>
  );
  return Providers;
};

// Renders inside the providers, and so does the `rerender` it returns. A
// feature's own provider, such as ActiveFamilyProvider, goes in `ui`.
export const renderScreen = async (
  ui: ReactElement,
  { queryClient = createTestQueryClient() }: RenderScreenOptions = {},
) => {
  const result = await render(ui, { wrapper: providersWith(queryClient) });
  return { ...result, queryClient };
};

// The same for a hook that has no screen of its own.
export const renderHookWithProviders = async <Result,>(
  hook: () => Result,
  { queryClient = createTestQueryClient() }: RenderScreenOptions = {},
) => {
  const result = await renderHook(hook, {
    wrapper: providersWith(queryClient),
  });
  return { ...result, queryClient };
};

export const press = (name: string) =>
  fireEvent.press(screen.getByRole("button", { name }));

// The refresh control is the scroll view's first child.
export const pullToRefresh = async (scrollViewTestID: string) => {
  // eslint-disable-next-line no-restricted-syntax -- neither has a role or text, and the refresh control's test mock drops a testID
  const [refreshControl] = screen.getByTestId(scrollViewTestID).children;
  if (refreshControl === undefined || typeof refreshControl === "string") {
    throw new Error("Expected the refresh control");
  }
  await fireEvent(refreshControl, "refresh");
};
