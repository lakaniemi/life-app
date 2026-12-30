import { QueryClientProvider } from "@tanstack/react-query";
import { useSyncExternalStore, type ReactNode } from "react";

import { TestPaperProvider } from "@/testing/paper-provider";
import { createTestQueryClient } from "@/testing/query-client";
import { SnackbarProvider } from "@/ui/snackbar";

// What stands in for the parts around the root layout's navigator in a
// navigation test (render-app.tsx). `jest.mock` is hoisted within its own
// file, so each navigation test file has these lines:
//   import type * as MockAppShell from "@/testing/mock-app-shell";
//   jest.mock("@/api/client");
//   jest.mock("expo-splash-screen", () => ({ preventAutoHideAsync: jest.fn() }));
//   jest.mock("@/ui/app-providers", () =>
//     jest
//       .requireActual<typeof MockAppShell>("@/testing/mock-app-shell")
//       .mockAppProviders(),
//   );
//   jest.mock("@/features/app-update/update-gate", () =>
//     jest
//       .requireActual<typeof MockAppShell>("@/testing/mock-app-shell")
//       .mockUpdateGate(),
//   );
//   jest.mock("@/features/session/session-provider", () =>
//     jest
//       .requireActual<typeof MockAppShell>("@/testing/mock-app-shell")
//       .mockSessionProvider(),
//   );
// This file can't import anything that imports what it replaces, such as the
// root layout: the factory would run inside itself.

type Children = { children: ReactNode };

type SessionStatus = "signedIn" | "signedOut";

let sessionStatus: SessionStatus = "signedOut";
const sessionListeners = new Set<() => void>();

// Re-renders the layout, like the real provider does. Inside `act` once the
// app is rendered.
export const setSession = (status: SessionStatus) => {
  sessionStatus = status;
  sessionListeners.forEach((listener) => {
    listener();
  });
};

const subscribeToSession = (listener: () => void) => {
  sessionListeners.add(listener);
  return () => sessionListeners.delete(listener);
};

const useSession = () => ({
  status: useSyncExternalStore(subscribeToSession, () => sessionStatus),
});

let queryClient = createTestQueryClient();

export const appQueryClient = () => queryClient;

// A signed-out user and an empty cache.
export const resetAppShell = () => {
  setSession("signedOut");
  queryClient = createTestQueryClient();
};

export const mockSessionProvider = () => ({
  SessionProvider: ({ children }: Children) => children,
  useSession,
});

// As renderScreen's providers.
export const mockAppProviders = () => ({
  AppProviders: ({ children }: Children) => (
    <QueryClientProvider client={queryClient}>
      <TestPaperProvider>
        <SnackbarProvider>{children}</SnackbarProvider>
      </TestPaperProvider>
    </QueryClientProvider>
  ),
});

export const mockUpdateGate = () => ({
  UpdateGate: ({ children }: Children) => children,
});
