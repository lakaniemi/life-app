import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";

import { ApiError, NetworkError } from "@/api/errors";
import type {
  ShoppingItemSuggestion,
  ShoppingListItem,
} from "@/features/shopping/api";
import { EditListScreen } from "@/features/shopping/edit-list-screen";
import type * as Fixtures from "@/testing/fixtures";
import {
  shoppingItemSuggestionFixture,
  shoppingListFixture,
  shoppingListItemFixture,
} from "@/testing/fixtures";
import { controlled, mockApi } from "@/testing/mock-api";
import type * as MockRouter from "@/testing/mock-router";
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
let mockUuidCount = 0;
jest.mock("expo-crypto", () => ({
  randomUUID: () => `uuid-${++mockUuidCount}`,
}));

const getLists = "GET /families/f1/shopping-lists?completed=false";
const getSuggestions = "GET /families/f1/shopping-item-suggestions";
const addItem = "POST /families/f1/shopping-lists/l1/items";
const removeBananas =
  "DELETE /families/f1/shopping-lists/l1/items/bananas-item";

const bananas = shoppingListItemFixture({
  id: "bananas-item",
  name: "Bananas",
  category: "produce",
});

let items: ShoppingListItem[];
let suggestions: ShoppingItemSuggestion[];
let api: ReturnType<typeof mockApi>;

beforeEach(() => {
  mockUuidCount = 0;
  items = [bananas];
  suggestions = [
    shoppingItemSuggestionFixture({ name: "Yoghurt" }),
    shoppingItemSuggestionFixture({ name: "Milk" }),
    shoppingItemSuggestionFixture({ name: "Bananas", category: "produce" }),
    shoppingItemSuggestionFixture({ name: "Apples", category: "produce" }),
  ];
  api = mockApi({
    [getLists]: () => ({ shoppingLists: [shoppingListFixture({ items })] }),
    [getSuggestions]: () => ({ shoppingItemSuggestions: suggestions }),
    [addItem]: controlled(({ body }) => {
      const added = shoppingListItemFixture(body as Partial<ShoppingListItem>);
      items = [...items, added];
      return { shoppingListItem: added };
    }),
    [removeBananas]: controlled(() => {
      items = items.filter(({ id }) => id !== bananas.id);
    }),
  });
});

afterEach(() => {
  onlineManager.setOnline(true);
});

const renderEditList = (listId = "l1") =>
  renderScreen(<EditListScreen listId={listId} />);

const findRow = (name: string) => screen.findByRole("checkbox", { name });
const getRow = (name: string) => screen.getByRole("checkbox", { name });

const pressRow = async (name: string) => fireEvent.press(await findRow(name));

const rowNames = () =>
  screen
    .getAllByRole("checkbox")
    // eslint-disable-next-line no-restricted-syntax -- no query returns the names in order
    .map((checkbox) => checkbox.props.accessibilityLabel as string);

describe("EditListScreen", () => {
  test("shows loading until the suggestions are there too", async () => {
    api.on(getSuggestions, never);
    await renderEditList();

    expect(api.requests(getLists)).toHaveLength(1);
    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
  });

  test("says so when offline with nothing cached", async () => {
    onlineManager.setOnline(false);
    await renderEditList();

    expect(screen.getByText(/You're offline/)).toBeOnTheScreen();
  });

  test.each([
    { query: "the lists", route: getLists } as const,
    { query: "the suggestions", route: getSuggestions } as const,
  ])(
    "shows an error when loading $query fails, and Retry loads again",
    async ({ route }) => {
      api.once(route, () => {
        throw new NetworkError("no response");
      });
      await renderEditList();
      await screen.findByText(/Couldn't connect/);

      await press("Retry");

      expect(await findRow("Milk")).toBeOnTheScreen();
    },
  );

  test("says when the list isn't among the open ones", async () => {
    await renderEditList("gone");

    expect(await screen.findByText(/already been completed/)).toBeOnTheScreen();
  });

  test("says where added items show up when there's nothing to show", async () => {
    items = [];
    suggestions = [];
    await renderEditList();

    expect(
      await screen.findByText(
        "The items you add will show up here the next time.",
      ),
    ).toBeOnTheScreen();
  });

  test("shows a ticked item as being on the list", async () => {
    items = [{ ...bananas, ticked: true }];
    await renderEditList();

    expect(await findRow("Bananas")).toBeChecked();
    expect(getRow("Apples")).not.toBeChecked();
  });
});

describe("tapping a row", () => {
  test("adds a suggestion with its category", async () => {
    await renderEditList();
    await pressRow("Milk");

    expect(getRow("Milk")).toBeChecked();
    expect(screen.getByText("2 on the list")).toBeOnTheScreen();
    expect(api.requests(addItem)).toEqual([
      {
        body: { id: "uuid-1", name: "Milk", category: "dairy", quantity: 1 },
      },
    ]);
  });

  test("removes an item that's on the list", async () => {
    await renderEditList();
    await pressRow("Bananas");

    expect(getRow("Bananas")).not.toBeChecked();
    expect(screen.getByText("0 on the list")).toBeOnTheScreen();
    expect(api.requests(removeBananas)).toHaveLength(1);
  });

  test("keeps the rows in place, also once it's saved", async () => {
    const inStoreOrder = ["Bananas", "Apples", "Yoghurt", "Milk"];
    await renderEditList();
    await findRow("Milk");
    expect(rowNames()).toEqual(inStoreOrder);

    await pressRow("Milk");
    await pressRow("Bananas");
    expect(rowNames()).toEqual(inStoreOrder);
    await act(() => {
      api.nextPending(addItem).succeed();
    });
    await act(() => {
      api.nextPending(removeBananas).succeed();
    });

    expect(api.requests(getLists)).toHaveLength(2);
    expect(rowNames()).toEqual(inStoreOrder);
    expect(getRow("Milk")).toBeChecked();
    expect(getRow("Bananas")).not.toBeChecked();
  });

  test("is undone when adding fails, and Retry adds the same item", async () => {
    await renderEditList();
    await pressRow("Milk");

    await act(() => {
      api.nextPending(addItem).fail();
    });

    expect(getRow("Milk")).not.toBeChecked();
    expect(screen.getByText("Couldn't add the item.")).toBeOnTheScreen();

    await press("Retry");

    expect(getRow("Milk")).toBeChecked();
    const [first, second] = api.requests(addItem);
    expect(second).toEqual(first);
  });

  test("counts an item once when it's added again before Retry", async () => {
    await renderEditList();
    await pressRow("Milk");
    await act(() => {
      api.nextPending(addItem).fail();
    });

    await pressRow("Milk");
    await press("Retry");

    expect(getRow("Milk")).toBeChecked();
    expect(screen.getByText("2 on the list")).toBeOnTheScreen();
  });

  test("shows no error when the item to remove is already gone", async () => {
    await renderEditList();
    await pressRow("Bananas");
    items = [];

    await act(() => {
      api
        .nextPending(removeBananas)
        .fail(new ApiError(404, "not_found", "Not found"));
    });

    expect(api.requests(getLists)).toHaveLength(2);
    expect(getRow("Bananas")).not.toBeChecked();
    expect(screen.queryByText(/Couldn't remove/)).toBeNull();
  });
});
