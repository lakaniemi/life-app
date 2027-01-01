import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";

import { NetworkError } from "@/api/errors";
import { ShoppingDashboardCard } from "@/features/shopping/dashboard-card";
import type * as Fixtures from "@/testing/fixtures";
import {
  shoppingListFixture,
  shoppingListItemFixture,
} from "@/testing/fixtures";
import { controlled, mockApi } from "@/testing/mock-api";
import type * as MockRouter from "@/testing/mock-router";
import { mockRouter } from "@/testing/mock-router";
import { never } from "@/testing/promises";
import { press, renderScreen } from "@/testing/render-screen";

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

let api: ReturnType<typeof mockApi>;

beforeEach(() => {
  api = mockApi({
    [getLists]: () => ({ shoppingLists: [shoppingListFixture()] }),
  });
});

afterEach(() => {
  onlineManager.setOnline(true);
});

const renderCard = () => renderScreen(<ShoppingDashboardCard />);

const queryCreateButton = () =>
  screen.queryByRole("button", { name: /Create a new list/ });

describe("ShoppingDashboardCard", () => {
  test("shows every open list with its item count, and no way to create another", async () => {
    api.on(getLists, () => ({
      shoppingLists: [
        shoppingListFixture({
          id: "l2",
          name: "Cottage trip",
          items: [
            shoppingListItemFixture({ id: "milk", name: "Milk" }),
            shoppingListItemFixture({ id: "butter", name: "Butter" }),
          ],
        }),
        shoppingListFixture({ id: "l1" }),
      ],
    }));
    await renderCard();

    expect(await screen.findByText("Cottage trip")).toBeOnTheScreen();
    expect(screen.getByText("2 items")).toBeOnTheScreen();
    expect(screen.getByText("List · 12 Oct")).toBeOnTheScreen();
    expect(screen.getByText("1 item")).toBeOnTheScreen();
    expect(queryCreateButton()).toBeNull();
  });

  test.each([
    { button: "Open", pathname: "/shopping-lists/[listId]" },
    { button: "Edit list", pathname: "/shopping-lists/[listId]/edit" },
  ])("$button opens $pathname", async ({ button, pathname }) => {
    await renderCard();
    await screen.findByText("List · 12 Oct");

    await press(button);

    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname,
      params: { listId: "l1" },
    });
  });

  test("shows loading until the lists load", async () => {
    api.on(getLists, never);
    await renderCard();

    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
  });

  test("says so when offline with nothing cached", async () => {
    onlineManager.setOnline(false);
    await renderCard();

    expect(screen.getByText(/You're offline/)).toBeOnTheScreen();
  });

  test("shows an error when loading fails, and Retry loads again", async () => {
    api.once(getLists, () => {
      throw new NetworkError("no response");
    });
    await renderCard();
    await screen.findByText(/Couldn't connect/);

    await press("Retry");

    expect(await screen.findByText("List · 12 Oct")).toBeOnTheScreen();
  });
});

describe("creating a list", () => {
  test("is undone when it fails, and Retry creates the same list", async () => {
    api.on(getLists, () => ({ shoppingLists: [] }));
    api.on(createList, controlled());
    await renderCard();

    await fireEvent.press(
      await screen.findByRole("button", { name: /Create a new list/ }),
    );
    expect(screen.getByText("0 items")).toBeOnTheScreen();
    await act(() => {
      api.nextPending(createList).fail();
    });

    expect(queryCreateButton()).toBeOnTheScreen();
    expect(screen.getByText("Couldn't create the list.")).toBeOnTheScreen();

    await press("Retry");

    expect(screen.getByText("0 items")).toBeOnTheScreen();
    const request = { body: { id: "new-list", kind: "groceries" } };
    expect(api.requests(createList)).toEqual([request, request]);
  });
});
