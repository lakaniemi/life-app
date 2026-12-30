import { router } from "expo-router";
import { act, screen } from "expo-router/testing-library";

import { apiFetch } from "@/api/client";
import { familyFixture } from "@/testing/fixtures";
import { mockApi } from "@/testing/mock-api";
import type * as MockAppShell from "@/testing/mock-app-shell";
import { setSession } from "@/testing/mock-app-shell";
import {
  cacheFamilies,
  expectModalWarning,
  renderApp,
  resetApp,
} from "@/testing/render-app";

jest.mock("@/api/client");
jest.mock("expo-splash-screen", () => ({ preventAutoHideAsync: jest.fn() }));
jest.mock("@/ui/app-providers", () =>
  jest
    .requireActual<typeof MockAppShell>("@/testing/mock-app-shell")
    .mockAppProviders(),
);
jest.mock("@/features/app-update/update-gate", () =>
  jest
    .requireActual<typeof MockAppShell>("@/testing/mock-app-shell")
    .mockUpdateGate(),
);
jest.mock("@/features/session/session-provider", () =>
  jest
    .requireActual<typeof MockAppShell>("@/testing/mock-app-shell")
    .mockSessionProvider(),
);

const nostromo = familyFixture({ name: "Nostromo" });

beforeEach(() => {
  resetApp();
  mockApi({ "GET /families": () => ({ families: [nostromo] }) });
});

describe("RootLayout's sign-in guard", () => {
  test("shows sign-in to a signed-out user who opens the app", async () => {
    setSession("signedOut");
    const app = await renderApp("/");

    expect(app.getPathname()).toBe("/sign-in");
    expect(screen.getByText("Sign-in screen")).toBeOnTheScreen();
    expect(apiFetch).not.toHaveBeenCalled();
  });

  test("keeps a signed-out user out of every other screen", async () => {
    setSession("signedOut");
    const app = await renderApp("/update");

    expect(app.getPathname()).toBe("/sign-in");
  });

  test("shows Home to a signed-in user who lands on sign-in", async () => {
    setSession("signedIn");
    cacheFamilies([nostromo]);
    const app = await renderApp("/sign-in");

    expect(app.getPathname()).toBe("/");
    expect(screen.getByText("Home of Nostromo")).toBeOnTheScreen();
  });

  test("moves to sign-in when the session ends", async () => {
    setSession("signedIn");
    cacheFamilies([nostromo]);
    const app = await renderApp("/");

    await act(() => {
      setSession("signedOut");
    });

    expect(app.getPathname()).toBe("/sign-in");
    expect(screen.getByText("Sign-in screen")).toBeOnTheScreen();
  });

  test("removes the open account panel when the session ends", async () => {
    expectModalWarning();
    setSession("signedIn");
    cacheFamilies([nostromo]);
    const app = await renderApp("/");
    await act(() => {
      router.navigate("/account");
    });
    expect(app.getPathname()).toBe("/account");

    await act(() => {
      setSession("signedOut");
    });

    expect(app.getPathname()).toBe("/sign-in");
    expect(screen.queryByText("Account panel")).toBeNull();
    expect(router.canGoBack()).toBe(false);
  });
});
