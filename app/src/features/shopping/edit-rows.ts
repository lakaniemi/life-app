import type {
  ShoppingItemSuggestion,
  ShoppingListItem,
} from "@/features/shopping/api";
import type { Category } from "@/features/shopping/categories";
import { isSameName } from "@/features/shopping/items";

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

// `removedRows` are the ones taken off the list during this visit. A name that
// was only on this list isn't suggested any more, and its row would disappear.
export const editRows = (
  items: ShoppingListItem[],
  suggestions: ShoppingItemSuggestion[],
  removedRows: EditRow[],
): EditRow[] => {
  const isSuggested = (row: { name: string }) =>
    suggestions.some(({ name }) => isSameName(name, row.name));
  const isOnList = (row: { name: string }) =>
    items.some(({ name }) => isSameName(name, row.name));

  // An item takes the place of its suggestion, so that a row stays where it is
  // when it's added or removed.
  const suggestedRows = suggestions.map((suggestion) => {
    const item = items.find(({ name }) => isSameName(name, suggestion.name));
    return item ? itemRow(item) : suggestion;
  });
  // Sorted for the same reason: these have no suggestion to hold their place.
  const otherRows = [
    ...items.map(itemRow),
    ...removedRows.filter((row) => !isOnList(row)),
  ]
    .filter((row) => !isSuggested(row))
    .sort((a, b) => a.name.localeCompare(b.name));

  return [...suggestedRows, ...otherRows];
};
