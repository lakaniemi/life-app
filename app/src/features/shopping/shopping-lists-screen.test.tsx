import { onlineManager } from "@tanstack/react-query";
import { fireEvent, screen } from "@testing-library/react-native";

import { NetworkError } from "@/api/errors";
import type { ShoppingList } from "@/features/shopping/api";
import { ShoppingListsScreen } from "@/features/shopping/shopping-lists-screen";
import type * as Fixtures from "@/testing/fixtures";
import { shoppingListFixture } from "@/testing/fixtures";
import { controlled, mockApi } from "@/testing/mock-api";
import type * as MockRouter from "@/testing/mock-router";
import { mockRouter } from "@/testing/mock-router";
import { never } from "@/testing/promises";
import { press, pullToRefresh, renderScreen } from "@/testing/render-screen";

jest.mock("@/api/client");
jest.mock("expo-router", () =>
  jest
    .requireActual<typeof MockRouter>("@/testing/mock-router")
    .mockExpoRouter(),
);
// The active family is tested with the families feature's own screens.
jest.mock("@/features/families/active-family", () => ({
  useActiveFamily: () =>
    jest.requireActual<typeof Fixtures>("@/testing/fixtures").familyFixture(),
}));
jest.mock("expo-crypto", () => ({ randomUUID: () => "new-list" }));

const getLists = "GET /families/f1/shopping-lists?completed=false";
const createList = "POST /families/f1/shopping-lists";

let shoppingLists: ShoppingList[];
let api: ReturnType<typeof mockApi>;

beforeEach(() => {
  shoppingLists = [
    shoppingListFixture({ id: "l3", name: "Newest" }),
    shoppingListFixture({ id: "l2", name: "Second" }),
    shoppingListFixture({ id: "l1", name: "Oldest" }),
  ];
  api = mockApi({ [getLists]: () => ({ shoppingLists }) });
});

afterEach(() => {
  onlineManager.setOnline(true);
});

describe("ShoppingListsScreen", () => {
  test("shows every open list", async () => {
    await renderScreen(<ShoppingListsScreen />);

    expect(await screen.findByText("Newest")).toBeOnTheScreen();
    expect(screen.getByText("Second")).toBeOnTheScreen();
    expect(screen.getByText("Oldest")).toBeOnTheScreen();
  });

  test("says so when no lists are open", async () => {
    shoppingLists = [];
    await renderScreen(<ShoppingListsScreen />);

    expect(await screen.findByText(/No open lists/)).toBeOnTheScreen();
  });

  test("creates a new list and opens its edit screen", async () => {
    api.on(createList, controlled());
    await renderScreen(<ShoppingListsScreen />);

    await fireEvent.press(
      await screen.findByRole("button", { name: /New list/ }),
    );
    await press("Skip");

    expect(api.requests(createList)).toHaveLength(1);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: "/shopping-lists/[listId]/edit",
      params: { listId: "new-list" },
    });
  });

  test("shows loading until the lists load", async () => {
    api.on(getLists, never);
    await renderScreen(<ShoppingListsScreen />);

    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
  });

  test("says so when offline with nothing cached", async () => {
    onlineManager.setOnline(false);
    await renderScreen(<ShoppingListsScreen />);

    expect(screen.getByText(/You're offline/)).toBeOnTheScreen();
  });

  test("shows an error when loading fails, and Retry loads again", async () => {
    api.once(getLists, () => {
      throw new NetworkError("no response");
    });
    await renderScreen(<ShoppingListsScreen />);
    await screen.findByText(/Couldn't connect/);

    await press("Retry");

    expect(await screen.findByText("Newest")).toBeOnTheScreen();
  });

  test("shows what others have changed when pulled down", async () => {
    await renderScreen(<ShoppingListsScreen />);
    await screen.findByText("Newest");
    shoppingLists = [shoppingListFixture({ id: "l4", name: "Added" })];

    await pullToRefresh("shopping-lists");

    expect(await screen.findByText("Added")).toBeOnTheScreen();
    expect(screen.queryByText("Newest")).toBeNull();
  });
});
