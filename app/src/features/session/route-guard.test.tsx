import { Text } from "react-native";
import { router } from "expo-router";
import { act, renderRouter, screen } from "expo-router/testing-library";
import type { ReactNode } from "react";

import RootLayout from "@/app/_layout";

jest.mock("expo-splash-screen", () => ({ preventAutoHideAsync: jest.fn() }));

const passThrough = ({ children }: { children: ReactNode }) => children;
jest.mock("@/ui/app-providers", () => ({ AppProviders: passThrough }));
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

const renderApp = (initialUrl: string) =>
  renderRouter(
    {
      _layout: RootLayout,
      index: () => <Text>Home</Text>,
      update: () => <Text>Update</Text>,
      account: () => <Text>Account panel</Text>,
      "sign-in": () => <Text>Sign-in screen</Text>,
    },
    { initialUrl },
  );

describe("RootLayout's route guard", () => {
  test("shows sign-in to a signed-out user who opens the app", async () => {
    mockSetStatus("signedOut");
    const app = await renderApp("/");

    expect(app.getPathname()).toBe("/sign-in");
    expect(screen.getByText("Sign-in screen")).toBeOnTheScreen();
  });

  test("keeps a signed-out user out of every other screen", async () => {
    mockSetStatus("signedOut");
    const app = await renderApp("/update");

    expect(app.getPathname()).toBe("/sign-in");
  });

  test("shows Home to a signed-in user who lands on sign-in", async () => {
    mockSetStatus("signedIn");
    const app = await renderApp("/sign-in");

    expect(app.getPathname()).toBe("/");
    expect(screen.getByText("Home")).toBeOnTheScreen();
  });

  test("moves to Home on sign-in", async () => {
    mockSetStatus("signedOut");
    const app = await renderApp("/");

    await act(async () => mockSetStatus("signedIn"));

    expect(app.getPathname()).toBe("/");
    expect(screen.getByText("Home")).toBeOnTheScreen();
  });

  test("moves to sign-in when the session ends", async () => {
    mockSetStatus("signedIn");
    const app = await renderApp("/");

    await act(async () => mockSetStatus("signedOut"));

    expect(app.getPathname()).toBe("/sign-in");
    expect(screen.getByText("Sign-in screen")).toBeOnTheScreen();
  });

  test("removes the open account panel when the session ends", async () => {
    mockSetStatus("signedIn");
    const app = await renderApp("/");
    await act(async () => router.navigate("/account"));
    expect(app.getPathname()).toBe("/account");

    await act(async () => mockSetStatus("signedOut"));

    expect(app.getPathname()).toBe("/sign-in");
    expect(screen.queryByText("Account panel")).toBeNull();
    expect(router.canGoBack()).toBe(false);
  });
});
