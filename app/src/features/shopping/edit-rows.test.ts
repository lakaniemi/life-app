import { editRows } from "@/features/shopping/edit-rows";
import {
  shoppingItemSuggestionFixture,
  shoppingListItemFixture,
} from "@/testing/fixtures";

const milk = shoppingItemSuggestionFixture({ name: "Milk" });
const yoghurt = shoppingItemSuggestionFixture({ name: "Yoghurt" });

describe("editRows", () => {
  test("puts an item in its suggestion's place, ignoring case, with its own name and category", () => {
    const item = shoppingListItemFixture({ name: "milk", category: "drinks" });

    expect(editRows([item], [milk, yoghurt])).toEqual([
      { name: "milk", category: "drinks", item },
      yoghurt,
    ]);
  });

  test("puts items without a suggestion last", () => {
    const item = shoppingListItemFixture({ name: "Butter" });

    expect(editRows([item], [milk, yoghurt])).toEqual([
      milk,
      yoghurt,
      { name: "Butter", category: "dairy", item },
    ]);
  });
});
