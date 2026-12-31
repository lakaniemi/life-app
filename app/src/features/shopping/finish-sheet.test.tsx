import { act, fireEvent, screen } from "@testing-library/react-native";

import { FinishSheet } from "@/features/shopping/finish-sheet";
import type * as Fixtures from "@/testing/fixtures";
import {
  shoppingListFixture,
  shoppingListItemFixture,
} from "@/testing/fixtures";
import { controlled, mockApi } from "@/testing/mock-api";
import type * as MockRouter from "@/testing/mock-router";
import { mockRouter } from "@/testing/mock-router";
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
jest.mock("expo-crypto", () => ({ randomUUID: () => "new-item" }));

const createList = "POST /families/f1/shopping-lists";
const completeList = "PATCH /families/f1/shopping-lists/l1";

const items = [
  shoppingListItemFixture({ id: "butter", name: "Butter", ticked: true }),
  shoppingListItemFixture({ id: "milk", name: "Milk", quantity: 2 }),
  shoppingListItemFixture({
    id: "bananas",
    name: "Bananas",
    category: "produce",
  }),
];

let api: ReturnType<typeof mockApi>;

beforeEach(() => {
  api = mockApi({
    "GET /families/f1/shopping-lists?completed=false": () => ({
      shoppingLists: [shoppingListFixture({ items })],
    }),
    [createList]: controlled(() => ({
      shoppingList: shoppingListFixture({ id: "l2" }),
    })),
    [completeList]: () => ({ shoppingList: shoppingListFixture({ items }) }),
  });
});

const renderSheet = async () => {
  await renderScreen(<FinishSheet listId="l1" nextListId="l2" />);
  await screen.findByRole("checkbox", { name: "2× Milk" });
};

const deselect = (name: string) =>
  fireEvent.press(screen.getByRole("checkbox", { name }));

describe("FinishSheet", () => {
  test("lists the items that aren't ticked, all selected", async () => {
    await renderSheet();

    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    expect(screen.getByRole("checkbox", { name: "2× Milk" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Bananas" })).toBeChecked();
  });

  test("moves the selected items to a new list before completing the old one", async () => {
    await renderSheet();
    await deselect("Bananas");

    await press("Move 1 item to a new list");

    expect(api.requests(createList)).toEqual([
      {
        body: {
          id: "l2",
          kind: "groceries",
          items: [
            { id: "new-item", name: "Milk", category: "dairy", quantity: 2 },
          ],
        },
      },
    ]);
    expect(api.requests(completeList)).toEqual([]);

    await act(() => {
      api.nextPending(createList).succeed();
    });

    expect(api.requests(completeList)).toEqual([{ body: { completed: true } }]);
  });

  test("can't move anything with nothing selected", async () => {
    await renderSheet();
    expect(
      screen.getByRole("button", { name: "Move 2 items to a new list" }),
    ).toBeEnabled();

    await deselect("2× Milk");
    await deselect("Bananas");

    expect(
      screen.getByRole("button", { name: "Move 0 items to a new list" }),
    ).toBeDisabled();
  });

  test("creates no list when nothing is needed, whatever is selected", async () => {
    await renderSheet();

    await press("No thanks, just finish");

    expect(api.requests(completeList)).toEqual([{ body: { completed: true } }]);
    expect(api.requests(createList)).toEqual([]);
  });

  test("closes without finishing", async () => {
    await renderSheet();

    await press("Close");

    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(api.requests(createList)).toEqual([]);
    expect(api.requests(completeList)).toEqual([]);
  });
});
