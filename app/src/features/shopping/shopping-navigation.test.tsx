import { router } from "expo-router";
import { act, screen } from "expo-router/testing-library";

import { familyFixture, shoppingListFixture } from "@/testing/fixtures";
import { mockApi } from "@/testing/mock-api";
import type * as MockAppShell from "@/testing/mock-app-shell";
import { setSession } from "@/testing/mock-app-shell";
import {
  cacheFamilies,
  pressOnceShown,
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

beforeEach(() => {
  resetApp();
  setSession("signedIn");
  cacheFamilies([familyFixture()]);
  mockApi({
    "GET /families": () => ({ families: [familyFixture()] }),
    "GET /families/f1/shopping-lists?completed=false": () => ({
      shoppingLists: [shoppingListFixture({ id: "l1" })],
    }),
  });
});

describe("navigation of a shopping list", () => {
  test("opens the list that the route names", async () => {
    await renderApp("/shopping-lists/l1");

    expect(
      await screen.findByRole("checkbox", { name: "Milk" }),
    ).toBeOnTheScreen();
  });

  test("goes back to the Home below from a list that isn't open", async () => {
    const app = await renderApp("/");
    await screen.findByText("Home of Nostromo");
    await act(() => {
      router.push("/shopping-lists/gone");
    });

    await pressOnceShown("Go to Home");

    expect(app.getPathname()).toBe("/");
    expect(router.canGoBack()).toBe(false);
  });

  test("goes Home from a list that isn't open when a link started the app", async () => {
    const app = await renderApp("/shopping-lists/gone");

    await pressOnceShown("Go to Home");

    expect(await screen.findByText("Home of Nostromo")).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/");
    expect(router.canGoBack()).toBe(false);
  });
});
