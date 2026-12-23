import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { Text } from "react-native";
import { router } from "expo-router";
import { act, renderRouter, screen } from "expo-router/testing-library";
import type { ReactNode } from "react";

import { apiFetch } from "@/api/client";
import { createTestQueryClient } from "@/api/test-utils";
import RootLayout from "@/app/_layout";
import { useActiveFamily } from "@/features/families/active-family";
import { familyKeys } from "@/features/families/api";
import { SnackbarProvider } from "@/ui/snackbar";

jest.mock("@/api/client");
jest.mock("expo-splash-screen", () => ({ preventAutoHideAsync: jest.fn() }));

const passThrough = ({ children }: { children: ReactNode }) => children;
let mockQueryClient: QueryClient;
const mockProviders = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={mockQueryClient}>
    <SnackbarProvider>{children}</SnackbarProvider>
  </QueryClientProvider>
);
jest.mock("@/ui/app-providers", () => ({
  AppProviders: (props: { children: ReactNode }) => mockProviders(props),
}));
jest.mock("@/features/app-update/update-gate", () => ({
  UpdateGate: passThrough,
}));

// A status the test can switch, which re-renders the layout like the real
// provider does.
jest.mock("@/features/session/session-provider", () => {
  const { useSyncExternalStore } = jest.requireActual("react");
  let status = "signedOut";
  const listeners = new Set<() => void>();
  return {
    SessionProvider: ({ children }: { children: ReactNode }) => children,
    useSession: () => ({
      status: useSyncExternalStore(
        (listener: () => void) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        () => status,
      ),
    }),
    mockSetStatus: (next: string) => {
      status = next;
      listeners.forEach((listener) => listener());
    },
  };
});

const { mockSetStatus } = jest.requireMock<{
  mockSetStatus: (status: "signedIn" | "signedOut") => void;
}>("@/features/session/session-provider");

const nostromo = { id: "f1", name: "Nostromo", role: "admin" };
const sulaco = { id: "f2", name: "Sulaco", role: "member" };

beforeEach(() => {
  mockQueryClient = createTestQueryClient();
  jest.mocked(apiFetch).mockResolvedValue({ families: [nostromo] });
});

afterEach(() => {
  jest.mocked(apiFetch).mockReset();
});

const cacheFamilies = (families: (typeof nostromo)[]) =>
  mockQueryClient.setQueryData(familyKeys.list(), { families });

// Throws if it's ever rendered without a family.
const HomeProbe = () => <Text>Home of {useActiveFamily().name}</Text>;

const renderApp = (initialUrl: string) =>
  renderRouter(
    {
      _layout: RootLayout,
      index: HomeProbe,
      "family-setup": () => <Text>Family setup</Text>,
      update: () => <Text>Update</Text>,
      account: () => <Text>Account panel</Text>,
      family: () => <Text>Family</Text>,
      "sign-in": () => <Text>Sign-in screen</Text>,
    },
    { initialUrl },
  );

// When a guard removes Home from under the open account panel, the panel is
// first in the stack for one render. Expo Router warns about that in
// development, once.
const expectModalWarning = () =>
  jest.spyOn(console, "warn").mockImplementation(() => {});

describe("RootLayout's sign-in guard", () => {
  test("shows sign-in to a signed-out user who opens the app", async () => {
    mockSetStatus("signedOut");
    const app = await renderApp("/");

    expect(app.getPathname()).toBe("/sign-in");
    expect(screen.getByText("Sign-in screen")).toBeOnTheScreen();
    expect(apiFetch).not.toHaveBeenCalled();
  });

  test("keeps a signed-out user out of every other screen", async () => {
    mockSetStatus("signedOut");
    const app = await renderApp("/update");

    expect(app.getPathname()).toBe("/sign-in");
  });

  test("shows Home to a signed-in user who lands on sign-in", async () => {
    mockSetStatus("signedIn");
    cacheFamilies([nostromo]);
    const app = await renderApp("/sign-in");

    expect(app.getPathname()).toBe("/");
    expect(screen.getByText("Home of Nostromo")).toBeOnTheScreen();
  });

  test("moves to sign-in when the session ends", async () => {
    mockSetStatus("signedIn");
    cacheFamilies([nostromo]);
    const app = await renderApp("/");

    await act(async () => mockSetStatus("signedOut"));

    expect(app.getPathname()).toBe("/sign-in");
    expect(screen.getByText("Sign-in screen")).toBeOnTheScreen();
  });

  test("removes the open account panel when the session ends", async () => {
    expectModalWarning();
    mockSetStatus("signedIn");
    cacheFamilies([nostromo]);
    const app = await renderApp("/");
    await act(async () => router.navigate("/account"));
    expect(app.getPathname()).toBe("/account");

    await act(async () => mockSetStatus("signedOut"));

    expect(app.getPathname()).toBe("/sign-in");
    expect(screen.queryByText("Account panel")).toBeNull();
    expect(router.canGoBack()).toBe(false);
  });
});

describe("RootLayout's family guard", () => {
  test("opens Home with the first family in the cache", async () => {
    mockSetStatus("signedIn");
    cacheFamilies([nostromo, sulaco]);
    const app = await renderApp("/");

    expect(app.getPathname()).toBe("/");
    expect(screen.getByText("Home of Nostromo")).toBeOnTheScreen();
  });

  test("shows setup after sign-in until the families are known, and then Home", async () => {
    let answer: (response: unknown) => void = () => undefined;
    jest
      .mocked(apiFetch)
      .mockReturnValue(new Promise((resolve) => (answer = resolve)));
    mockSetStatus("signedOut");
    const app = await renderApp("/");

    await act(async () => mockSetStatus("signedIn"));
    expect(app.getPathname()).toBe("/family-setup");

    await act(async () => answer({ families: [nostromo] }));

    expect(await screen.findByText("Home of Nostromo")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/");
    expect(router.canGoBack()).toBe(false);
  });

  test("keeps a user without a family in setup", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ families: [] });
    mockSetStatus("signedIn");
    const app = await renderApp("/");

    expect(await screen.findByText("Family setup")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/family-setup");
  });

  test("lets a user without a family install an update, and return", async () => {
    jest.mocked(apiFetch).mockResolvedValue({ families: [] });
    mockSetStatus("signedIn");
    const app = await renderApp("/");

    await act(async () => router.push("/update"));
    expect(app.getPathname()).toBe("/update");

    await act(async () => router.back());
    expect(app.getPathname()).toBe("/family-setup");
  });

  test("closes the family's screens when the family is gone", async () => {
    mockSetStatus("signedIn");
    cacheFamilies([nostromo]);
    const app = await renderApp("/");

    await act(async () => cacheFamilies([]));

    expect(await screen.findByText("Family setup")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/family-setup");
    expect(router.canGoBack()).toBe(false);
  });

  test("closes the open account panel too when the family is gone", async () => {
    expectModalWarning();
    mockSetStatus("signedIn");
    cacheFamilies([nostromo]);
    const app = await renderApp("/");
    await act(async () => router.navigate("/account"));
    expect(app.getPathname()).toBe("/account");

    await act(async () => cacheFamilies([]));

    expect(await screen.findByText("Family setup")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/family-setup");
    expect(router.canGoBack()).toBe(false);
  });

  test("never shows the previous user's family to the next one", async () => {
    mockSetStatus("signedIn");
    cacheFamilies([nostromo]);
    const app = await renderApp("/");

    await act(async () => mockSetStatus("signedOut"));
    mockQueryClient.clear();
    jest.mocked(apiFetch).mockReturnValue(new Promise(() => {}));
    await act(async () => mockSetStatus("signedIn"));

    expect(app.getPathname()).toBe("/family-setup");
    expect(screen.queryByText("Home of Nostromo")).toBeNull();
  });
});
