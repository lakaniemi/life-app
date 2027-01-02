import {
  hashKey,
  useMutation,
  useMutationState,
  useQueryClient,
} from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { apiFetch } from "@/api/client";
import { deleteIgnoringNotFound } from "@/api/delete-ignoring-not-found";
import { useApiQuery } from "@/api/use-api-query";
import { useOptimisticMutation } from "@/api/use-optimistic-mutation";
import {
  addShoppingList,
  addShoppingListItem,
  removeShoppingList,
  removeShoppingListItem,
  renameShoppingList,
  updateShoppingListItem,
} from "@/features/shopping/cache-updates";
import { categories } from "@/features/shopping/categories";

const shoppingListItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.enum(categories).catch("other"),
  quantity: z.number(),
  ticked: z.boolean(),
});

export type ShoppingListItem = z.infer<typeof shoppingListItemSchema>;

const shoppingListSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  createdAt: z.string(),
  items: z.array(shoppingListItemSchema),
});

export type ShoppingList = z.infer<typeof shoppingListSchema>;

const shoppingListsSchema = z.object({
  shoppingLists: z.array(shoppingListSchema),
});

export type ShoppingLists = z.infer<typeof shoppingListsSchema>;

const shoppingListEnvelopeSchema = z.object({
  shoppingList: shoppingListSchema,
});

const shoppingListItemEnvelopeSchema = z.object({
  shoppingListItem: shoppingListItemSchema,
});

const shoppingItemSuggestionSchema = z.object({
  name: z.string(),
  category: z.enum(categories).catch("other"),
});

export type ShoppingItemSuggestion = z.infer<
  typeof shoppingItemSuggestionSchema
>;

const shoppingItemSuggestionsSchema = z.object({
  shoppingItemSuggestions: z.array(shoppingItemSuggestionSchema),
});

export const shoppingKeys = {
  openLists: (familyId: string) =>
    ["families", familyId, "shopping-lists", "open"] as const,
  itemSuggestions: (familyId: string) =>
    ["families", familyId, "shopping-item-suggestions"] as const,
  finishList: (nextListId: string) => ["finish-list", nextListId] as const,
};

export const useOpenShoppingLists = (familyId: string) =>
  useApiQuery({
    queryKey: shoppingKeys.openLists(familyId),
    queryFn: ({ signal }) =>
      apiFetch(
        `/families/${familyId}/shopping-lists?completed=false`,
        shoppingListsSchema,
        { signal },
      ),
  });

export const useShoppingItemSuggestions = (familyId: string) =>
  useApiQuery({
    queryKey: shoppingKeys.itemSuggestions(familyId),
    queryFn: ({ signal }) =>
      apiFetch(
        `/families/${familyId}/shopping-item-suggestions`,
        shoppingItemSuggestionsSchema,
        { signal },
      ),
  });

// The creation date only shows until the lists are fetched again. The API sets
// its own.
type CreatedList = { id: string; createdAt: string; name?: string };

export const useCreateList = (familyId: string) => {
  const { t } = useTranslation();

  return useOptimisticMutation({
    queryKey: shoppingKeys.openLists(familyId),
    mutationFn: ({ id, name }: CreatedList) =>
      apiFetch(
        `/families/${familyId}/shopping-lists`,
        shoppingListEnvelopeSchema,
        { method: "POST", body: { id, kind: "groceries", name } },
      ),
    applyChange: (current: ShoppingLists, { id, name, createdAt }) =>
      addShoppingList(current, {
        id,
        name: name ?? null,
        createdAt,
        items: [],
      }),
    failureMessage: t("shopping.lists.createFailed"),
  });
};

type RenamedList = { listId: string; name: string };

export const useRenameList = (familyId: string) => {
  const { t } = useTranslation();

  return useOptimisticMutation({
    queryKey: shoppingKeys.openLists(familyId),
    mutationFn: ({ listId, name }: RenamedList) =>
      apiFetch(
        `/families/${familyId}/shopping-lists/${listId}`,
        shoppingListEnvelopeSchema,
        { method: "PATCH", body: { name } },
      ),
    applyChange: (current: ShoppingLists, { listId, name }) =>
      renameShoppingList(current, listId, name),
    failureMessage: t("shopping.edit.renameFailed"),
  });
};

export const useDeleteList = (familyId: string) => {
  const { t } = useTranslation();

  return useOptimisticMutation({
    queryKey: shoppingKeys.openLists(familyId),
    mutationFn: ({ listId }: { listId: string }) =>
      deleteIgnoringNotFound(`/families/${familyId}/shopping-lists/${listId}`),
    applyChange: (current: ShoppingLists, { listId }) =>
      removeShoppingList(current, listId),
    failureMessage: t("shopping.edit.deleteFailed"),
  });
};

type AddedItem = { listId: string; item: ShoppingListItem };

export const useAddItem = (familyId: string) => {
  const { t } = useTranslation();

  return useOptimisticMutation({
    queryKey: shoppingKeys.openLists(familyId),
    mutationFn: ({
      listId,
      item: { id, name, category, quantity },
    }: AddedItem) =>
      apiFetch(
        `/families/${familyId}/shopping-lists/${listId}/items`,
        shoppingListItemEnvelopeSchema,
        { method: "POST", body: { id, name, category, quantity } },
      ),
    applyChange: (current: ShoppingLists, { listId, item }) =>
      addShoppingListItem(current, listId, item),
    failureMessage: t("shopping.edit.addFailed"),
  });
};

type RemovedItem = { listId: string; itemId: string };

export const useRemoveItem = (familyId: string) => {
  const { t } = useTranslation();

  return useOptimisticMutation({
    queryKey: shoppingKeys.openLists(familyId),
    mutationFn: ({ listId, itemId }: RemovedItem) =>
      deleteIgnoringNotFound(
        `/families/${familyId}/shopping-lists/${listId}/items/${itemId}`,
      ),
    applyChange: (current: ShoppingLists, { listId, itemId }) =>
      removeShoppingListItem(current, listId, itemId),
    failureMessage: t("shopping.edit.removeFailed"),
  });
};

type ChangedItem = {
  listId: string;
  itemId: string;
  changes: Partial<Pick<ShoppingListItem, "ticked" | "quantity" | "category">>;
};

export const useChangeItem = (familyId: string) => {
  const { t } = useTranslation();

  return useOptimisticMutation({
    queryKey: shoppingKeys.openLists(familyId),
    mutationFn: ({ listId, itemId, changes }: ChangedItem) =>
      apiFetch(
        `/families/${familyId}/shopping-lists/${listId}/items/${itemId}`,
        shoppingListItemEnvelopeSchema,
        { method: "PATCH", body: changes },
      ),
    applyChange: (current: ShoppingLists, { listId, itemId, changes }) =>
      updateShoppingListItem(current, listId, itemId, changes),
    failureMessage: t("shopping.changeFailed"),
  });
};

type FinishedList = { listId: string; itemsToMove: ShoppingListItem[] };

// Trying again with the same `nextListId` never creates a second new list.
export const useFinishList = (familyId: string, nextListId: string) => {
  const queryClient = useQueryClient();
  const openLists = shoppingKeys.openLists(familyId);

  return useMutation({
    mutationKey: shoppingKeys.finishList(nextListId),
    // The scope of the ticks, so that one still being saved gets there before
    // the list is completed.
    scope: { id: hashKey(openLists) },
    mutationFn: async ({ listId, itemsToMove }: FinishedList) => {
      // In this order, a failure in between loses no items.
      if (itemsToMove.length > 0) {
        await apiFetch(
          `/families/${familyId}/shopping-lists`,
          shoppingListEnvelopeSchema,
          {
            method: "POST",
            body: {
              id: nextListId,
              kind: "groceries",
              items: itemsToMove.map(({ name, category, quantity }) => ({
                id: randomUUID(),
                name,
                category,
                quantity,
              })),
            },
          },
        );
      }
      await apiFetch(
        `/families/${familyId}/shopping-lists/${listId}`,
        shoppingListEnvelopeSchema,
        { method: "PATCH", body: { completed: true } },
      );
    },
    // After a failure too, because the new list may have been created.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: openLists });
    },
  });
};

// The latest attempt to finish a list, whichever screen started it.
export const useFinishAttempt = (nextListId: string) =>
  useMutationState({
    filters: { mutationKey: shoppingKeys.finishList(nextListId) },
    select: ({ state }) => ({ status: state.status, error: state.error }),
  }).at(-1);
