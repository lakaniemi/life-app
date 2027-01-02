import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";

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
const changeBananas = "PATCH /families/f1/shopping-lists/l1/items/bananas-item";

const bananas = shoppingListItemFixture({
  id: "bananas-item",
  name: "Bananas",
  category: "produce",
});

const inStoreOrder = ["Bananas", "Apples", "Yoghurt", "Milk"];

let items: ShoppingListItem[];
let suggestions: ShoppingItemSuggestion[];
let api: ReturnType<typeof mockApi>;

beforeEach(() => {
  // Paper shows the field's placeholder after 50 ms. On a real timer, that can
  // happen in the middle of a slow test, outside act, which fails the test.
  jest.useFakeTimers();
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
    [changeBananas]: controlled(({ body }) => {
      const changed = { ...bananas, ...(body as Partial<ShoppingListItem>) };
      items = [changed];
      return { shoppingListItem: changed };
    }),
  });
});

afterEach(() => {
  jest.useRealTimers();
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

  test("says how to add items when there's nothing to show", async () => {
    items = [];
    suggestions = [];
    await renderEditList();

    expect(
      await screen.findByText("Start typing to add items"),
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

  test("keeps a removed item that isn't suggested in place, and adds it back with its category", async () => {
    const iceCream = { name: "Ice cream", category: "frozen" } as const;
    items = [
      shoppingListItemFixture({ id: "ice-cream-item", ...iceCream }),
      shoppingListItemFixture({
        id: "peas-item",
        name: "Peas",
        category: "frozen",
      }),
    ];
    const removeIceCream =
      "DELETE /families/f1/shopping-lists/l1/items/ice-cream-item";
    api.on(removeIceCream, controlled());
    suggestions = [];
    await renderEditList();
    await pressRow("Ice cream");
    items = items.filter(({ name }) => name !== "Ice cream");
    await act(() => {
      api.nextPending(removeIceCream).succeed();
    });

    expect(getRow("Ice cream")).not.toBeChecked();
    expect(rowNames()).toEqual(["Ice cream", "Peas"]);

    await pressRow("Ice cream");

    expect(getRow("Ice cream")).toBeChecked();
    expect(api.requests(addItem)).toEqual([
      { body: { id: "uuid-1", quantity: 1, ...iceCream } },
    ]);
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

describe("changing a quantity", () => {
  const increase = "Increase quantity of Bananas";
  const decrease = "Decrease quantity of Bananas";

  const renderWithBananas = async (quantity = 1) => {
    items = [{ ...bananas, quantity }];
    const result = await renderEditList();
    await findRow("Bananas");
    return result;
  };

  const waitUntilSaved = () =>
    act(() => {
      jest.advanceTimersByTime(600);
    });

  test("shows every tap at once, and saves only the last", async () => {
    await renderWithBananas();
    await press(increase);
    await press(increase);
    await press(increase);

    expect(screen.getByText("4")).toBeOnTheScreen();
    expect(api.requests(changeBananas)).toHaveLength(0);

    await waitUntilSaved();

    expect(screen.getByText("4")).toBeOnTheScreen();
    expect(api.requests(changeBananas)).toEqual([{ body: { quantity: 4 } }]);
  });

  test("goes no lower than 1", async () => {
    await renderWithBananas(2);
    await press(decrease);

    expect(screen.getByRole("button", { name: decrease })).toBeDisabled();
    expect(screen.getByRole("button", { name: increase })).toBeEnabled();
  });

  test("goes no higher than 99", async () => {
    await renderWithBananas(98);
    await press(increase);

    expect(screen.getByRole("button", { name: increase })).toBeDisabled();
    expect(screen.getByRole("button", { name: decrease })).toBeEnabled();
  });

  test("is saved when the screen closes right after a tap", async () => {
    const { unmount } = await renderWithBananas();
    await press(increase);
    await unmount();

    expect(api.requests(changeBananas)).toEqual([{ body: { quantity: 2 } }]);
  });

  test("sends nothing when it's back where it started", async () => {
    await renderWithBananas();
    await press(increase);
    await press(decrease);
    await waitUntilSaved();

    expect(screen.getByText("1")).toBeOnTheScreen();
    expect(api.requests(changeBananas)).toHaveLength(0);
  });

  // Its row moves to the suggestion's category, so the old one unmounts, which
  // normally saves.
  test("isn't saved after the item is removed", async () => {
    suggestions = [
      shoppingItemSuggestionFixture({ name: "Bananas", category: "snacks" }),
    ];
    await renderWithBananas();
    await press(increase);
    await pressRow("Bananas");
    await waitUntilSaved();

    expect(getRow("Bananas")).not.toBeChecked();
    expect(api.requests(removeBananas)).toHaveLength(1);
    await act(() => {
      api.nextPending(removeBananas).succeed();
    });
    expect(api.requests(changeBananas)).toHaveLength(0);
  });

  test("goes back when saving fails, and Retry saves it again", async () => {
    await renderWithBananas();
    await press(increase);
    await waitUntilSaved();

    await act(() => {
      api.nextPending(changeBananas).fail();
    });
    await waitUntilSaved();

    expect(screen.getByText("1")).toBeOnTheScreen();
    expect(screen.getByText(/Couldn't save the change/)).toBeOnTheScreen();

    await press("Retry");
    await waitUntilSaved();

    expect(screen.getByText("2")).toBeOnTheScreen();
    expect(api.requests(changeBananas)).toHaveLength(2);
  });
});

describe("changing a category", () => {
  const withBananasInFrozen = ["Apples", "Yoghurt", "Milk", "Bananas"];

  const longPressRow = async (name: string) =>
    fireEvent(await findRow(name), "longPress");

  const findCategory = (name: string) => screen.findByRole("button", { name });

  const expectDialogClosed = () =>
    waitFor(() => {
      expect(screen.queryByRole("button", { name: "Frozen" })).toBeNull();
    });

  test("moves the item to the chosen category", async () => {
    await renderEditList();
    await longPressRow("Bananas");

    expect(await findCategory("Fruit & vegetables")).toBeSelected();
    expect(await findCategory("Frozen")).not.toBeSelected();

    await press("Frozen");

    await expectDialogClosed();
    expect(rowNames()).toEqual(withBananasInFrozen);
    expect(screen.getByText("Moved Bananas to Frozen")).toBeOnTheScreen();
    expect(api.requests(changeBananas)).toEqual([
      { body: { category: "frozen" } },
    ]);
  });

  test("is offered to screen readers as an action", async () => {
    await renderEditList();
    const row = await findRow("Bananas");
    // eslint-disable-next-line no-restricted-syntax -- no query finds an element by its actions
    expect(row.props.accessibilityActions).toEqual([
      { name: "changeCategory", label: "Change category" },
    ]);

    await fireEvent(row, "accessibilityAction", {
      nativeEvent: { actionName: "changeCategory" },
    });

    expect(await findCategory("Frozen")).toBeOnTheScreen();
  });

  test("sends nothing when the category stays the same", async () => {
    await renderEditList();
    await longPressRow("Bananas");
    await findCategory("Frozen");

    await press("Fruit & vegetables");

    await expectDialogClosed();
    expect(api.requests(changeBananas)).toHaveLength(0);
  });

  test("isn't offered for a suggestion", async () => {
    await renderEditList();
    const row = await findRow("Milk");
    // eslint-disable-next-line no-restricted-syntax -- no query finds an element by its actions
    expect(row.props.accessibilityActions).toBeUndefined();

    await fireEvent(row, "longPress");
    await pressRow("Milk");

    expect(getRow("Milk")).toBeChecked();
    expect(screen.queryByRole("button", { name: "Frozen" })).toBeNull();
  });

  test("is undone when saving fails", async () => {
    await renderEditList();
    await longPressRow("Bananas");
    await findCategory("Frozen");
    await press("Frozen");
    expect(rowNames()).toEqual(withBananasInFrozen);

    await act(() => {
      api.nextPending(changeBananas).fail();
    });

    expect(rowNames()).toEqual(inStoreOrder);
    expect(screen.getByText(/Couldn't save the change/)).toBeOnTheScreen();
  });
});

describe("typing", () => {
  const field = () => screen.getByLabelText("Add an item…");

  const type = async (text: string) => {
    await findRow("Bananas");
    await fireEvent.changeText(field(), text);
  };

  // Not the whole name, which also has the icon's character.
  const addButton = () =>
    screen.getByRole("button", { name: /Add “(2× )?Soy sauce”/ });

  const pressEnter = () => fireEvent(field(), "submitEditing");

  const typeAndEnter = async (text: string) => {
    await type(text);
    await pressEnter();
  };

  test("filters the rows by name, and Clear shows them all again", async () => {
    await renderEditList();
    await type("2 AN");
    expect(rowNames()).toEqual(["Bananas"]);

    await press("Clear");

    expect(rowNames()).toEqual(inStoreOrder);
  });

  test("gives a tapped match the number in front", async () => {
    await renderEditList();
    await type("2 mi");
    await pressRow("Milk");

    expect(api.requests(addItem)).toEqual([
      {
        body: { id: "uuid-1", name: "Milk", category: "dairy", quantity: 2 },
      },
    ]);
    expect(screen.getByText("Added 2× Milk")).toBeOnTheScreen();
    expect(field()).toHaveDisplayValue("");
  });

  test("removes a tapped match that's on the list", async () => {
    await renderEditList();
    await type("ban");
    await pressRow("Bananas");

    expect(api.requests(removeBananas)).toHaveLength(1);
    expect(screen.getByText("Removed Bananas")).toBeOnTheScreen();
    expect(field()).toHaveDisplayValue("");
  });

  test("adds a known name on Enter, with its own spelling and category", async () => {
    await renderEditList();
    await typeAndEnter("apples");

    expect(api.requests(addItem)).toEqual([
      {
        body: {
          id: "uuid-1",
          name: "Apples",
          category: "produce",
          quantity: 1,
        },
      },
    ]);
    expect(screen.getByText("Added Apples")).toBeOnTheScreen();
    expect(field()).toHaveDisplayValue("");
  });

  test.each(["Enter", "a tap"])(
    "changes the quantity of an item on the list with %s",
    async (how) => {
      await renderEditList();
      await type("3 bananas");
      await (how === "Enter" ? pressEnter() : pressRow("Bananas"));

      expect(api.requests(changeBananas)).toEqual([{ body: { quantity: 3 } }]);
      expect(screen.getByText("Changed to 3× Bananas")).toBeOnTheScreen();
    },
  );

  test("says when the item is already on the list, and sends nothing", async () => {
    await renderEditList();
    await typeAndEnter("bananas");

    expect(
      screen.getByText("Bananas is already on the list"),
    ).toBeOnTheScreen();
    expect(api.requests(changeBananas)).toHaveLength(0);
    expect(api.requests(addItem)).toHaveLength(0);
  });

  test("does nothing on Enter without text", async () => {
    await renderEditList();
    await typeAndEnter("  ");

    expect(rowNames()).toEqual(inStoreOrder);
    expect(screen.getByText("1 on the list")).toBeOnTheScreen();
    expect(screen.queryByText(/Choose a category/)).toBeNull();
  });

  test("shows the count again after the message", async () => {
    await renderEditList();
    await typeAndEnter("milk");
    expect(screen.queryByText("2 on the list")).toBeNull();

    await act(() => {
      jest.advanceTimersByTime(3000);
    });

    expect(screen.getByText("2 on the list")).toBeOnTheScreen();
  });

  describe("a new name", () => {
    test.each(["Enter", "the Add button"])(
      "is added with %s once its category is chosen",
      async (how) => {
        await renderEditList();
        await type("2 Soy sauce");
        await (how === "Enter" ? pressEnter() : fireEvent.press(addButton()));

        expect(
          screen.getByText("Choose a category to add “2× Soy sauce”"),
        ).toBeOnTheScreen();
        expect(api.requests(addItem)).toHaveLength(0);

        await press("Sauces, spices & oils");

        expect(api.requests(addItem)).toEqual([
          {
            body: {
              id: "uuid-1",
              name: "Soy sauce",
              category: "condiments",
              quantity: 2,
            },
          },
        ]);
        expect(getRow("Soy sauce")).toBeChecked();
        expect(screen.getByText("Added 2× Soy sauce")).toBeOnTheScreen();
        expect(field()).toHaveDisplayValue("");
      },
    );

    test("isn't added when cancelled, and the text stays", async () => {
      await renderEditList();
      await typeAndEnter("Soy sauce");
      await press("Cancel");

      expect(screen.queryByText(/Choose a category/)).toBeNull();
      expect(addButton()).toBeOnTheScreen();
      expect(field()).toHaveDisplayValue("Soy sauce");
      expect(api.requests(addItem)).toHaveLength(0);
    });

    test("needs Enter again after the text is edited", async () => {
      await renderEditList();
      await typeAndEnter("Soy");
      await fireEvent.changeText(field(), "Soy sauce");

      expect(screen.queryByText(/Choose a category/)).toBeNull();
      expect(addButton()).toBeOnTheScreen();
    });
  });
});
