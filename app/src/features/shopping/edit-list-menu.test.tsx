import { act, fireEvent, screen } from "@testing-library/react-native";

import { EditListMenu } from "@/features/shopping/edit-list-menu";
import type * as Fixtures from "@/testing/fixtures";
import { shoppingListFixture } from "@/testing/fixtures";
import { controlled, mockApi } from "@/testing/mock-api";
import { press, renderScreen } from "@/testing/render-screen";

jest.mock("@/api/client");
// The active family is tested with the families feature's own screens.
jest.mock("@/features/families/active-family", () => ({
  useActiveFamily: () =>
    jest.requireActual<typeof Fixtures>("@/testing/fixtures").familyFixture(),
}));

const getLists = "GET /families/f1/shopping-lists?completed=false";
const renameList = "PATCH /families/f1/shopping-lists/l1";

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

const openDialog = async () => {
  await fireEvent.press(
    await screen.findByRole("button", { name: "List options" }),
  );
  await fireEvent.press(await screen.findByText("Rename list"));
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
