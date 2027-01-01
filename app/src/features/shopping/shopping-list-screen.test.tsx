import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";

import { NetworkError } from "@/api/errors";
import type { ShoppingListItem } from "@/features/shopping/api";
import { ShoppingListScreen } from "@/features/shopping/shopping-list-screen";
import type * as Fixtures from "@/testing/fixtures";
import {
  shoppingListFixture,
  shoppingListItemFixture,
} from "@/testing/fixtures";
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
jest.mock("expo-crypto", () => ({ randomUUID: () => "l2" }));

const getLists = "GET /families/f1/shopping-lists?completed=false";
const changeMilk = "PATCH /families/f1/shopping-lists/l1/items/milk";

const milk = shoppingListItemFixture({ id: "milk", name: "Milk" });
const yoghurt = shoppingListItemFixture({ id: "yoghurt", name: "Yoghurt" });
const bananas = shoppingListItemFixture({
  id: "bananas",
  name: "Bananas",
  category: "produce",
});

let items: ShoppingListItem[];
let api: ReturnType<typeof mockApi>;

beforeEach(() => {
  items = [milk, yoghurt, bananas];
  api = mockApi({
    [getLists]: () => ({ shoppingLists: [shoppingListFixture({ items })] }),
    [changeMilk]: controlled(({ body }) => {
      const changed = { ...milk, ...(body as { ticked: boolean }) };
      items = items.map((item) => (item.id === milk.id ? changed : item));
      return { shoppingListItem: changed };
    }),
    "PATCH /families/f1/shopping-lists/l1/items/yoghurt": controlled(),
  });
});

afterEach(() => {
  onlineManager.setOnline(true);
});

const renderList = (listId = "l1") =>
  renderScreen(<ShoppingListScreen listId={listId} />);

// A row's text is hidden from screen readers, which read the checkbox's label.
const findItem = (name: string) => screen.findByRole("checkbox", { name });
const queryItem = (name: string) => screen.queryByRole("checkbox", { name });

const itemNames = () =>
  screen
    .getAllByRole("checkbox")
    // eslint-disable-next-line no-restricted-syntax -- no query returns the names in order
    .map((checkbox) => checkbox.props.accessibilityLabel as string);

describe("ShoppingListScreen", () => {
  test("groups the items in store order, without empty categories", async () => {
    await renderList();

    expect(await screen.findByText("Fruit & vegetables")).toBeOnTheScreen();
    expect(screen.getByText("Dairy & eggs")).toBeOnTheScreen();
    expect(screen.queryByText("Bread")).toBeNull();
    expect(itemNames()).toEqual(["Bananas", "Milk", "Yoghurt"]);
  });

  test("shows the list's name", async () => {
    api.on(getLists, () => ({
      shoppingLists: [shoppingListFixture({ name: "Cottage trip" })],
    }));
    await renderList();

    expect(await screen.findByText("Cottage trip")).toBeOnTheScreen();
  });

  test("shows the creation date of a list without a name", async () => {
    await renderList();

    expect(await screen.findByText("List · 12 Oct")).toBeOnTheScreen();
  });

  test("shows how much is ticked", async () => {
    items = [{ ...milk, ticked: true }, yoghurt, bananas];
    await renderList();

    expect(await screen.findByText("1 of 3 ticked")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("checkbox", { name: "Yoghurt" }));

    expect(screen.getByText("2 of 3 ticked")).toBeOnTheScreen();
  });

  test("shows an item under Other when the app doesn't know its category", async () => {
    api.on(getLists, () => ({
      shoppingLists: [
        { ...shoppingListFixture(), items: [{ ...milk, category: "pets" }] },
      ],
    }));
    await renderList();

    expect(await screen.findByText("Other")).toBeOnTheScreen();
    expect(itemNames()).toEqual(["Milk"]);
  });

  test("shows a quantity only when it's more than one", async () => {
    items = [{ ...milk, quantity: 2 }, yoghurt];
    await renderList();

    await screen.findByText("Dairy & eggs");
    expect(itemNames()).toEqual(["2× Milk", "Yoghurt"]);
  });

  test("shows loading until the lists load", async () => {
    api.on(getLists, never);
    await renderList();

    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
  });

  test("says so when offline with nothing cached", async () => {
    onlineManager.setOnline(false);
    await renderList();

    expect(screen.getByText(/You're offline/)).toBeOnTheScreen();
  });

  test("shows an error when loading fails, and Retry loads again", async () => {
    api.once(getLists, () => {
      throw new NetworkError("no response");
    });
    await renderList();
    await screen.findByText(/Couldn't connect/);

    await press("Retry");

    expect(await findItem("Milk")).toBeOnTheScreen();
  });

  test("shows the list's name also when it's empty, and says so", async () => {
    items = [];
    await renderList();

    expect(
      await screen.findByText("The list currently has no items"),
    ).toBeOnTheScreen();
    expect(screen.getByText("List · 12 Oct")).toBeOnTheScreen();
  });

  test("says when the list isn't among the open ones", async () => {
    await renderList("gone");

    expect(
      await screen.findByText(
        "This list doesn't exist or has already been completed.",
      ),
    ).toBeOnTheScreen();
  });

  test("shows what others have changed when pulled down", async () => {
    items = [milk];
    await renderList();
    await findItem("Milk");
    items = [yoghurt];

    await pullToRefresh("shopping-list");

    expect(await findItem("Yoghurt")).toBeOnTheScreen();
    expect(queryItem("Milk")).toBeNull();
  });
});

describe("ticking an item", () => {
  const milkCheckbox = () => screen.getByRole("checkbox", { name: "Milk" });

  const pressMilk = async () => fireEvent.press(await findItem("Milk"));

  test("shows at once, keeps the item in place and is saved", async () => {
    await renderList();

    await pressMilk();

    expect(milkCheckbox()).toBeChecked();
    expect(itemNames()).toEqual(["Bananas", "Milk", "Yoghurt"]);
    expect(api.requests(changeMilk)).toEqual([{ body: { ticked: true } }]);

    await act(() => {
      api.nextPending(changeMilk).succeed();
    });

    expect(milkCheckbox()).toBeChecked();
  });

  test("unticks a ticked item", async () => {
    items = [{ ...milk, ticked: true }];
    await renderList();

    await pressMilk();

    expect(milkCheckbox()).not.toBeChecked();
    expect(api.requests(changeMilk)).toEqual([{ body: { ticked: false } }]);
  });

  test("is undone when saving fails, and Retry ticks it again", async () => {
    await renderList();
    await pressMilk();

    await act(() => {
      api.nextPending(changeMilk).fail();
    });

    expect(milkCheckbox()).not.toBeChecked();
    expect(
      screen.getByText("Couldn't save the change to the item."),
    ).toBeOnTheScreen();

    await press("Retry");

    expect(milkCheckbox()).toBeChecked();
    expect(api.requests(changeMilk)[1]).toEqual({ body: { ticked: true } });
  });
});

describe("finishing a list", () => {
  const completeList = "PATCH /families/f1/shopping-lists/l1";

  const finishButton = () =>
    screen.getByRole("button", { name: /Finish shopping/ });

  beforeEach(() => {
    api.on(
      completeList,
      controlled(() => ({ shoppingList: shoppingListFixture({ items }) })),
    );
  });

  test("isn't offered on an empty list", async () => {
    items = [];
    await renderList();
    await screen.findByText(/no items/);

    expect(
      screen.queryByRole("button", { name: /Finish shopping/ }),
    ).toBeNull();
  });

  test("opens the question even when nothing is ticked", async () => {
    await renderList();
    await findItem("Milk");

    await fireEvent.press(finishButton());

    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: "/shopping-lists/[listId]/finish",
      params: { listId: "l1", nextListId: "l2" },
    });
    expect(api.requests(completeList)).toEqual([]);
  });

  test("asks nothing and creates no list when everything is ticked", async () => {
    items = [{ ...milk, ticked: true }];
    await renderList();
    await findItem("Milk");

    await fireEvent.press(finishButton());

    expect(api.requests(completeList)).toEqual([{ body: { completed: true } }]);
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(finishButton()).toBeDisabled();
  });

  test("waits for a tick that's still being saved", async () => {
    items = [milk];
    await renderList();
    await fireEvent.press(await findItem("Milk"));

    await fireEvent.press(finishButton());
    expect(api.requests(completeList)).toEqual([]);
    await act(() => {
      api.nextPending(changeMilk).succeed();
    });

    expect(api.requests(completeList)).toHaveLength(1);
  });

  test("says when it fails, and can be tried again", async () => {
    items = [{ ...milk, ticked: true }];
    await renderList();
    await findItem("Milk");
    await fireEvent.press(finishButton());

    await act(() => {
      api.nextPending(completeList).fail(new NetworkError("no response"));
    });
    expect(screen.getByText(/Couldn't connect/)).toBeOnTheScreen();
    await fireEvent.press(finishButton());

    expect(api.requests(completeList)).toHaveLength(2);
    expect(screen.queryByText(/Couldn't connect/)).toBeNull();
  });
});
