import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";

import { EditListMenu } from "@/features/shopping/edit-list-menu";
import type * as Fixtures from "@/testing/fixtures";
import { shoppingListFixture } from "@/testing/fixtures";
import { controlled, mockApi } from "@/testing/mock-api";
import type * as MockRouter from "@/testing/mock-router";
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

const getLists = "GET /families/f1/shopping-lists?completed=false";
const renameList = "PATCH /families/f1/shopping-lists/l1";
const deleteList = "DELETE /families/f1/shopping-lists/l1";

let name: string | null;
let api: ReturnType<typeof mockApi>;

beforeEach(() => {
  name = null;
  api = mockApi({
    [getLists]: () => ({ shoppingLists: [shoppingListFixture({ name })] }),
    [renameList]: controlled(({ body }) => {
      ({ name } = body as { name: string });
      return { shoppingList: shoppingListFixture({ name }) };
    }),
  });
});

const chooseFromMenu = async (option: string) => {
  await fireEvent.press(
    await screen.findByRole("button", { name: "List options" }),
  );
  await fireEvent.press(await screen.findByText(option));
};

const openDialog = async () => {
  await chooseFromMenu("Rename list");
  return screen.findByLabelText("List name");
};

const rename = async (newName: string) => {
  await fireEvent.changeText(await openDialog(), newName);
  await press("Save");
};

describe("renaming a list from its menu", () => {
  test("names an unnamed list at once, and the name stays when saved", async () => {
    await renderScreen(<EditListMenu listId="l1" />);

    await rename("Cottage trip");

    expect(api.requests(renameList)).toEqual([
      { body: { name: "Cottage trip" } },
    ]);
    expect(await openDialog()).toHaveDisplayValue("Cottage trip");

    await press("Cancel");
    await act(() => {
      api.nextPending(renameList).succeed();
    });

    expect(await openDialog()).toHaveDisplayValue("Cottage trip");
  });

  test("is undone when saving fails, and Retry saves it again", async () => {
    name = "Party";
    await renderScreen(<EditListMenu listId="l1" />);
    await rename("Cottage trip");

    await act(() => {
      api.nextPending(renameList).fail();
    });

    expect(screen.getByText("Couldn't rename the list.")).toBeOnTheScreen();
    expect(await openDialog()).toHaveDisplayValue("Party");

    await press("Cancel");
    await press("Retry");

    expect(await openDialog()).toHaveDisplayValue("Cottage trip");
    expect(api.requests(renameList)).toHaveLength(2);
  });
});

// Where deleting leads, and what happens when it fails, is tested in
// shopping-navigation.test.tsx.
describe("deleting a list from its menu", () => {
  test.each([
    { listName: "Cottage trip", title: "Delete “Cottage trip”?" },
    { listName: null, title: /^Delete “List · .+”\?$/ },
  ])(
    "asks first, and Cancel keeps the list (name: $listName)",
    async ({ listName, title }) => {
      name = listName;
      api.on(deleteList, controlled());
      await renderScreen(<EditListMenu listId="l1" />);

      await chooseFromMenu("Delete list");
      expect(await screen.findByText(title)).toBeOnTheScreen();
      await press("Cancel");

      await waitFor(() => {
        expect(screen.queryByText(title)).toBeNull();
      });
      expect(api.requests(deleteList)).toEqual([]);
      expect(
        screen.getByRole("button", { name: "List options" }),
      ).toBeOnTheScreen();
    },
  );
});
