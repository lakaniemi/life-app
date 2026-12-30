import { useTranslation } from "react-i18next";
import { z } from "zod";

import { apiFetch } from "@/api/client";
import { useApiQuery } from "@/api/use-api-query";
import { useOptimisticMutation } from "@/api/use-optimistic-mutation";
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

type ShoppingLists = z.infer<typeof shoppingListsSchema>;

const shoppingListItemEnvelopeSchema = z.object({
  shoppingListItem: shoppingListItemSchema,
});

export const shoppingKeys = {
  openLists: (familyId: string) =>
    ["families", familyId, "shopping-lists", "open"] as const,
};

// With their items. A screen for one list picks it from here by id.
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

type TickChange = { listId: string; itemId: string; ticked: boolean };

export const useTickItem = (familyId: string) => {
  const { t } = useTranslation();

  return useOptimisticMutation({
    queryKey: shoppingKeys.openLists(familyId),
    mutationFn: ({ listId, itemId, ticked }: TickChange) =>
      apiFetch(
        `/families/${familyId}/shopping-lists/${listId}/items/${itemId}`,
        shoppingListItemEnvelopeSchema,
        { method: "PATCH", body: { ticked } },
      ),
    applyChange: (current: ShoppingLists, { listId, itemId, ticked }) => ({
      shoppingLists: current.shoppingLists.map((list) =>
        list.id === listId
          ? {
              ...list,
              items: list.items.map((item) =>
                item.id === itemId ? { ...item, ticked } : item,
              ),
            }
          : list,
      ),
    }),
    failureMessage: t("shopping.tickFailed"),
  });
};
