import type {
  ShoppingItemSuggestion,
  ShoppingListItem,
} from "@/features/shopping/api";
import type { Category } from "@/features/shopping/categories";
import { isSameName } from "@/features/shopping/is-same-name";

export type EditRow = {
  name: string;
  category: Category;
  // Only when it's on the list.
  item?: ShoppingListItem;
};

const itemRow = (item: ShoppingListItem): EditRow => ({
  name: item.name,
  category: item.category,
  item,
});

// An item takes the place of its suggestion, so that a row stays where it is
// when it's added or removed.
export const editRows = (
  items: ShoppingListItem[],
  suggestions: ShoppingItemSuggestion[],
): EditRow[] => {
  const suggestedRows = suggestions.map((suggestion) => {
    const item = items.find(({ name }) => isSameName(name, suggestion.name));
    return item ? itemRow(item) : suggestion;
  });
  const otherRows = items
    .filter(
      (item) => !suggestions.some(({ name }) => isSameName(name, item.name)),
    )
    .map(itemRow);

  return [...suggestedRows, ...otherRows];
};
