import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";

import { NetworkError } from "@/api/errors";
import { ShoppingHomeSection } from "@/features/shopping/home-section";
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

const renderSection = () => renderScreen(<ShoppingHomeSection />);

describe("ShoppingHomeSection", () => {
  test("shows the open lists with their item counts, and offers a new one", async () => {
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
    await renderSection();

    expect(await screen.findByText("Cottage trip")).toBeOnTheScreen();
    expect(screen.getByText("2 items")).toBeOnTheScreen();
    expect(screen.getByText("List · 12 Oct")).toBeOnTheScreen();
    expect(screen.getByText("1 item")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: /New list/ })).toBeOnTheScreen();
    expect(screen.queryByText(/Show all/)).toBeNull();
    expect(screen.queryByText(/No open lists/)).toBeNull();
  });

  test("says that no lists are open, and offers a new one", async () => {
    api.on(getLists, () => ({ shoppingLists: [] }));
    await renderSection();

    expect(await screen.findByText("No open lists")).toBeOnTheScreen();
    expect(
      screen.getByText("Start one, and the whole family can add to it."),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: /New list/ })).toBeOnTheScreen();
  });

  test("shows only the two newest of three lists, and a way to all of them", async () => {
    api.on(getLists, () => ({
      shoppingLists: [
        shoppingListFixture({ id: "l3", name: "Newest" }),
        shoppingListFixture({ id: "l2", name: "Second" }),
        shoppingListFixture({ id: "l1", name: "Oldest" }),
      ],
    }));
    await renderSection();

    expect(await screen.findByText("Newest")).toBeOnTheScreen();
    expect(screen.getByText("Second")).toBeOnTheScreen();
    expect(screen.queryByText("Oldest")).toBeNull();

    await press("Show all 3");

    expect(mockRouter.push).toHaveBeenCalledWith("/shopping-lists");
  });

  test("opens a list when its row is pressed", async () => {
    await renderSection();

    await fireEvent.press(await screen.findByText("List · 12 Oct"));

    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: "/shopping-lists/[listId]",
      params: { listId: "l1" },
    });
  });

  test("opens a list's edit screen from its pencil", async () => {
    await renderSection();

    await fireEvent.press(await screen.findByLabelText("Edit List · 12 Oct"));

    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: "/shopping-lists/[listId]/edit",
      params: { listId: "l1" },
    });
  });

  test("shows loading until the lists load", async () => {
    api.on(getLists, never);
    await renderSection();

    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
  });

  test("says so when offline with nothing cached", async () => {
    onlineManager.setOnline(false);
    await renderSection();

    expect(screen.getByText(/You're offline/)).toBeOnTheScreen();
  });

  test("shows an error when loading fails, and Retry loads again", async () => {
    api.once(getLists, () => {
      throw new NetworkError("no response");
    });
    await renderSection();
    await screen.findByText(/Couldn't connect/);

    await press("Retry");

    expect(await screen.findByText("List · 12 Oct")).toBeOnTheScreen();
  });
});

describe("creating a list", () => {
  beforeEach(() => {
    api.on(getLists, () => ({ shoppingLists: [] }));
    api.on(createList, controlled());
  });

  const openDialog = async () => {
    await renderSection();
    await fireEvent.press(
      await screen.findByRole("button", { name: /New list/ }),
    );
    return screen.getByLabelText("List name");
  };

  test("shows the list with the given name at once", async () => {
    const input = await openDialog();
    await fireEvent.changeText(input, " Cottage trip ");

    await press("Create");

    expect(screen.getByText("Cottage trip")).toBeOnTheScreen();
    expect(api.requests(createList)).toEqual([
      { body: { id: "new-list", kind: "groceries", name: "Cottage trip" } },
    ]);
  });

  test("needs no name when skipped", async () => {
    await openDialog();

    await press("Skip");

    expect(screen.getByText(/^List · /)).toBeOnTheScreen();
    expect(api.requests(createList)).toEqual([
      { body: { id: "new-list", kind: "groceries" } },
    ]);
  });

  test("skips the name on Enter without text", async () => {
    const input = await openDialog();

    await fireEvent(input, "submitEditing");

    expect(screen.getByText(/^List · /)).toBeOnTheScreen();
  });

  test("creates nothing when the dialog is closed", async () => {
    await openDialog();

    await press("Close modal");

    expect(screen.queryByLabelText("List name")).toBeNull();
    expect(screen.getByText("No open lists")).toBeOnTheScreen();
    expect(api.requests(createList)).toEqual([]);
  });

  test("is undone when it fails, and Retry creates the same list", async () => {
    const input = await openDialog();
    await fireEvent.changeText(input, "Cottage trip");
    await press("Create");
    await act(() => {
      api.nextPending(createList).fail();
    });

    expect(screen.queryByText("Cottage trip")).toBeNull();
    expect(screen.getByText("Couldn't create the list.")).toBeOnTheScreen();

    await press("Retry");

    expect(screen.getByText("Cottage trip")).toBeOnTheScreen();
    const [first, second] = api.requests(createList);
    expect(second).toEqual(first);
  });
});
