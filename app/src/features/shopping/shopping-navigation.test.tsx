import { router } from "expo-router";
import { act, fireEvent, screen } from "expo-router/testing-library";

import {
  familyFixture,
  shoppingItemSuggestionFixture,
  shoppingListFixture,
  shoppingListItemFixture,
} from "@/testing/fixtures";
import { controlled, mockApi } from "@/testing/mock-api";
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

let mockUuidCount = 0;
jest.mock("expo-crypto", () => ({
  randomUUID: () => `uuid-${++mockUuidCount}`,
}));

const getLists = "GET /families/f1/shopping-lists?completed=false";

let api: ReturnType<typeof mockApi>;

beforeEach(() => {
  resetApp();
  setSession("signedIn");
  cacheFamilies([familyFixture()]);
  api = mockApi({
    "GET /families": () => ({ families: [familyFixture()] }),
    [getLists]: () => ({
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

describe("navigation of editing a list", () => {
  test.each([
    { button: "Edit list", items: [shoppingListItemFixture()] },
    { button: "Add items", items: [] },
  ])(
    "opens from $button, and Back returns to the list with what was added",
    async ({ button, items }) => {
      api.on(getLists, () => ({
        shoppingLists: [shoppingListFixture({ items })],
      }));
      api.on("GET /families/f1/shopping-item-suggestions", () => ({
        shoppingItemSuggestions: [
          shoppingItemSuggestionFixture({ name: "Yoghurt" }),
        ],
      }));
      api.on("POST /families/f1/shopping-lists/l1/items", controlled());
      const app = await renderApp("/shopping-lists/l1");

      await pressOnceShown(button);
      expect(app.getPathname()).toBe("/shopping-lists/l1/edit");
      await fireEvent.press(
        await screen.findByRole("checkbox", { name: "Yoghurt" }),
      );
      await act(() => {
        router.back();
      });

      expect(app.getPathname()).toBe("/shopping-lists/l1");
      expect(
        screen.getByRole("checkbox", { name: "Yoghurt" }),
      ).not.toBeChecked();
    },
  );
});

describe("navigation of finishing a list", () => {
  const createList = "POST /families/f1/shopping-lists";
  const completeList = "PATCH /families/f1/shopping-lists/l1";
  const shoppingList = shoppingListFixture({
    id: "l1",
    items: [
      shoppingListItemFixture({ id: "butter", name: "Butter", ticked: true }),
      shoppingListItemFixture({ id: "milk", name: "Milk" }),
    ],
  });

  beforeEach(() => {
    let openLists = [shoppingList];
    api.on(getLists, () => ({ shoppingLists: openLists }));
    api.on(createList, () => ({ shoppingList }));
    api.on(
      completeList,
      controlled(() => {
        openLists = [];
        return { shoppingList };
      }),
    );
  });

  const openListFromHome = async () => {
    const app = await renderApp("/");
    await screen.findByText("Home of Nostromo");
    await act(() => {
      router.push("/shopping-lists/l1");
    });
    return app;
  };

  const moveMilk = async () => {
    await pressOnceShown(/Finish shopping/);
    await pressOnceShown(/^Move 1/);
  };

  test("returns to the list while saving, and then goes Home", async () => {
    const app = await openListFromHome();

    await moveMilk();
    expect(app.getPathname()).toBe("/shopping-lists/l1");
    expect(
      screen.getByRole("button", { name: /Finish shopping/ }),
    ).toBeDisabled();
    await act(() => {
      api.nextPending(completeList).succeed();
    });

    expect(app.getPathname()).toBe("/");
    expect(router.canGoBack()).toBe(false);
  });

  test("shows a failure on the list, and trying again creates no second list", async () => {
    const app = await openListFromHome();
    await moveMilk();

    await act(() => {
      api.nextPending(completeList).fail();
    });
    expect(screen.getByText(/The server had a problem/)).toBeOnTheScreen();
    expect(app.getPathname()).toBe("/shopping-lists/l1");
    await moveMilk();

    const [first, second] = api
      .requests(createList)
      .map(({ body }) => (body as { id: string }).id);
    expect(first).toBeDefined();
    expect(second).toBe(first);
  });
});
