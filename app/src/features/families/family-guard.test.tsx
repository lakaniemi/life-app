import { router } from "expo-router";
import { act, fireEvent, screen } from "expo-router/testing-library";

import type { Family } from "@/features/families/api";
import { familyFixture, userFixture } from "@/testing/fixtures";
import { controlled, mockApi } from "@/testing/mock-api";
import type * as MockAppShell from "@/testing/mock-app-shell";
import { appQueryClient, setSession } from "@/testing/mock-app-shell";
import { never } from "@/testing/promises";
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

const nostromo = familyFixture({ id: "f1", name: "Nostromo" });
const sulaco = familyFixture({ id: "f2", name: "Sulaco", role: "member" });

// The families the API answers with, which creating one changes.
let api: ReturnType<typeof mockApi>;
let families: Family[];

beforeEach(() => {
  resetApp();
  families = [nostromo];
  api = mockApi({
    "GET /me": () => ({ user: userFixture() }),
    "GET /families": () => ({ families }),
    "POST /families": () => {
      families = [nostromo];
      return { family: nostromo };
    },
  });
});

describe("RootLayout's family guard", () => {
  test("opens Home with the first family in the cache", async () => {
    setSession("signedIn");
    cacheFamilies([nostromo, sulaco]);
    const app = await renderApp("/");

    expect(app.getPathname()).toBe("/");
    expect(screen.getByText("Home of Nostromo")).toBeOnTheScreen();
  });

  test("shows setup after sign-in until the families are known, and then Home", async () => {
    api.on(
      "GET /families",
      controlled(() => ({ families })),
    );
    setSession("signedOut");
    const app = await renderApp("/");

    await act(() => {
      setSession("signedIn");
    });
    expect(app.getPathname()).toBe("/family-setup");

    await act(() => {
      api.nextPending("GET /families").succeed();
    });

    expect(await screen.findByText("Home of Nostromo")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/");
    expect(router.canGoBack()).toBe(false);
  });

  test("keeps a user without a family in setup", async () => {
    families = [];
    setSession("signedIn");
    const app = await renderApp("/");

    expect(await screen.findByText("Family setup")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/family-setup");
  });

  test("doesn't let a user without a family invite anyone", async () => {
    families = [];
    setSession("signedIn");
    const app = await renderApp("/invite");

    expect(app.getPathname()).toBe("/family-setup");
  });

  test("lets a user without a family install an update, and return", async () => {
    families = [];
    setSession("signedIn");
    const app = await renderApp("/");

    await act(() => {
      router.push("/update");
    });
    expect(app.getPathname()).toBe("/update");

    await act(() => {
      router.back();
    });
    expect(app.getPathname()).toBe("/family-setup");
  });

  test("closes the family's screens when the family is gone", async () => {
    setSession("signedIn");
    cacheFamilies([nostromo]);
    const app = await renderApp("/");

    await act(() => cacheFamilies([]));

    expect(await screen.findByText("Family setup")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/family-setup");
    expect(router.canGoBack()).toBe(false);
  });

  test("closes the open account panel too when the family is gone", async () => {
    expectModalWarning();
    setSession("signedIn");
    cacheFamilies([nostromo]);
    const app = await renderApp("/");
    await act(() => {
      router.navigate("/account");
    });
    expect(app.getPathname()).toBe("/account");

    await act(() => cacheFamilies([]));

    expect(await screen.findByText("Family setup")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/family-setup");
    expect(router.canGoBack()).toBe(false);
  });

  test("ends on Home alone after creating a family", async () => {
    families = [];
    setSession("signedIn");
    const app = await renderApp("/");
    await screen.findByText("Family setup");
    await act(() => {
      router.push("/create-family");
    });

    await fireEvent.press(
      await screen.findByRole("button", { name: "Create family" }),
    );

    expect(await screen.findByText("Home of Nostromo")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/");
    expect(router.canGoBack()).toBe(false);
  });

  test("opens Home from the create page when an earlier attempt did create the family", async () => {
    families = [];
    setSession("signedIn");
    const app = await renderApp("/");
    await screen.findByText("Family setup");
    families = [nostromo];

    await act(() => {
      router.push("/create-family");
    });

    expect(await screen.findByText("Home of Nostromo")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/");
    expect(router.canGoBack()).toBe(false);
  });

  test("doesn't let a user with a family create another", async () => {
    setSession("signedIn");
    cacheFamilies([nostromo]);
    const app = await renderApp("/create-family");

    expect(app.getPathname()).toBe("/");
  });

  test("never shows the previous user's family to the next one", async () => {
    setSession("signedIn");
    cacheFamilies([nostromo]);
    const app = await renderApp("/");

    await act(() => {
      setSession("signedOut");
    });
    appQueryClient().clear();
    api.on("GET /families", never);
    await act(() => {
      setSession("signedIn");
    });

    expect(app.getPathname()).toBe("/family-setup");
    expect(screen.queryByText("Home of Nostromo")).toBeNull();
  });
});
