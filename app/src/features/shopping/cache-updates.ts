import type { ShoppingListItem, ShoppingLists } from "@/features/shopping/api";

export const updateShoppingListItem = (
  { shoppingLists }: ShoppingLists,
  listId: string,
  itemId: string,
  changes: Partial<ShoppingListItem>,
): ShoppingLists => {
  const updateItem = (item: ShoppingListItem) =>
    item.id === itemId ? { ...item, ...changes } : item;

  return {
    shoppingLists: shoppingLists.map((list) =>
      list.id === listId
        ? { ...list, items: list.items.map(updateItem) }
        : list,
    ),
  };
};
