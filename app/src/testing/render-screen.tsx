import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactElement } from "react";

import { createTestQueryClient } from "@/api/test-utils";
import { SnackbarProvider } from "@/ui/snackbar";
import { TestPaperProvider } from "@/ui/test-utils";

type RenderScreenOptions = {
  // To start with cached data. Otherwise each render gets an empty cache.
  queryClient?: ReturnType<typeof createTestQueryClient>;
};

// Renders inside the providers every screen has in the app. A feature's own
// provider, such as ActiveFamilyProvider, goes in `ui`.
export const renderScreen = async (
  ui: ReactElement,
  { queryClient = createTestQueryClient() }: RenderScreenOptions = {},
) => {
  const result = await render(
    <QueryClientProvider client={queryClient}>
      <TestPaperProvider>
        <SnackbarProvider>{ui}</SnackbarProvider>
      </TestPaperProvider>
    </QueryClientProvider>,
  );
  return { ...result, queryClient };
};

export const press = (name: string) =>
  fireEvent.press(screen.getByRole("button", { name }));
