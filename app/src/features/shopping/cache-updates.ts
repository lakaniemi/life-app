import type {
  ShoppingList,
  ShoppingListItem,
  ShoppingLists,
} from "@/features/shopping/api";
import { isSameName } from "@/features/shopping/items";

// First, because the API returns the newest list first.
export const addShoppingList = (
  { shoppingLists }: ShoppingLists,
  newList: ShoppingList,
): ShoppingLists => ({ shoppingLists: [newList, ...shoppingLists] });

export const renameShoppingList = (
  { shoppingLists }: ShoppingLists,
  listId: string,
  name: string,
): ShoppingLists => ({
  shoppingLists: shoppingLists.map((list) =>
    list.id === listId ? { ...list, name } : list,
  ),
});

export const removeShoppingList = (
  { shoppingLists }: ShoppingLists,
  listId: string,
): ShoppingLists => ({
  shoppingLists: shoppingLists.filter(({ id }) => id !== listId),
});

const updateItems = (
  { shoppingLists }: ShoppingLists,
  listId: string,
  update: (items: ShoppingListItem[]) => ShoppingListItem[],
): ShoppingLists => ({
  shoppingLists: shoppingLists.map((list) =>
    list.id === listId ? { ...list, items: update(list.items) } : list,
  ),
});

// Like the API, changes nothing when the name is already on the list.
export const addShoppingListItem = (
  lists: ShoppingLists,
  listId: string,
  newItem: ShoppingListItem,
): ShoppingLists =>
  updateItems(lists, listId, (items) =>
    items.some(({ name }) => isSameName(name, newItem.name))
      ? items
      : [...items, newItem],
  );

export const updateShoppingListItem = (
  lists: ShoppingLists,
  listId: string,
  itemId: string,
  changes: Partial<ShoppingListItem>,
): ShoppingLists =>
  updateItems(lists, listId, (items) =>
    items.map((item) => (item.id === itemId ? { ...item, ...changes } : item)),
  );

export const removeShoppingListItem = (
  lists: ShoppingLists,
  listId: string,
  itemId: string,
): ShoppingLists =>
  updateItems(lists, listId, (items) =>
    items.filter(({ id }) => id !== itemId),
  );
