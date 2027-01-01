import { randomUUID } from "expo-crypto";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, StyleSheet } from "react-native";
import { Text, useTheme } from "react-native-paper";

import { errorMessage } from "@/api/error-message";
import { isWaitingForConnection } from "@/api/query-state";
import { useActiveFamily } from "@/features/families/active-family";
import {
  useAddItem,
  useChangeItem,
  useOpenShoppingLists,
  useRemoveItem,
  useShoppingItemSuggestions,
  type ShoppingItemSuggestion,
  type ShoppingList,
  type ShoppingListItem,
} from "@/features/shopping/api";
import { groupByCategory, type Category } from "@/features/shopping/categories";
import { CategoryCard } from "@/features/shopping/category-card";
import { ChangeCategoryDialog } from "@/features/shopping/change-category-dialog";
import { EditItemRow } from "@/features/shopping/edit-item-row";
import { editRows, type EditRow } from "@/features/shopping/edit-rows";
import { ListNotOpen } from "@/features/shopping/list-not-open";
import { EmptyState } from "@/ui/empty-state";
import { ErrorState } from "@/ui/error-state";
import { LoadingState } from "@/ui/loading-state";
import { Screen } from "@/ui/screen";

export const EditListScreen = ({ listId }: { listId: string }) => (
  <Screen>
    <EditListContent listId={listId} />
  </Screen>
);

const EditListContent = ({ listId }: { listId: string }) => {
  const { t } = useTranslation();
  const { id: familyId } = useActiveFamily();
  const lists = useOpenShoppingLists(familyId);
  const suggestions = useShoppingItemSuggestions(familyId);

  if (isWaitingForConnection(lists) || isWaitingForConnection(suggestions)) {
    return <ErrorState message={t("errors.offline")} />;
  }

  if (lists.isLoadingError || suggestions.isLoadingError) {
    return (
      <ErrorState
        message={errorMessage(lists.error ?? suggestions.error)}
        onRetry={() => {
          void lists.refetch();
          void suggestions.refetch();
        }}
      />
    );
  }

  if (lists.isPending || suggestions.isPending) {
    return <LoadingState />;
  }

  const list = lists.data.shoppingLists.find(({ id }) => id === listId);

  if (list === undefined) {
    return <ListNotOpen />;
  }

  return (
    <ListEditor
      list={list}
      suggestions={suggestions.data.shoppingItemSuggestions}
    />
  );
};

type ListEditorProps = {
  list: ShoppingList;
  suggestions: ShoppingItemSuggestion[];
};

const ListEditor = ({ list, suggestions }: ListEditorProps) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { id: familyId } = useActiveFamily();
  // Only `mutate`, which stays the same between renders, and so do the handlers
  // below. Otherwise every tap would render every row again.
  const { mutate: addItem } = useAddItem(familyId);
  const { mutate: removeItem } = useRemoveItem(familyId);
  const { mutate: changeItem } = useChangeItem(familyId);
  const rows = editRows(list.items, suggestions);
  const [changingCategoryId, setChangingCategoryId] = useState<string>();
  // Looked up on every render, so that the dialog closes if someone else
  // removes the item.
  const itemChangingCategory = list.items.find(
    ({ id }) => id === changingCategoryId,
  );

  const toggle = ({ name, category, item }: EditRow) => {
    if (item) {
      removeItem({ listId: list.id, itemId: item.id });
    } else {
      addItem({
        listId: list.id,
        item: { id: randomUUID(), name, category, quantity: 1, ticked: false },
      });
    }
  };

  const changeQuantity = (item: ShoppingListItem, quantity: number) => {
    changeItem({ listId: list.id, itemId: item.id, changes: { quantity } });
  };

  const openCategories = (item: ShoppingListItem) => {
    setChangingCategoryId(item.id);
  };

  const closeCategories = () => {
    setChangingCategoryId(undefined);
  };

  const changeCategory = (item: ShoppingListItem, category: Category) => {
    closeCategories();
    if (category !== item.category) {
      changeItem({ listId: list.id, itemId: item.id, changes: { category } });
    }
  };

  return (
    <>
      <Text
        variant="labelLarge"
        style={[styles.count, { color: colors.onSurfaceVariant }]}
      >
        {t("shopping.edit.count", { total: list.items.length })}
      </Text>
      <ScrollView contentContainerStyle={styles.content}>
        {rows.length === 0 && (
          <EmptyState
            icon="cart-outline"
            title={t("shopping.edit.noRows.title")}
            description={t("shopping.edit.noRows.description")}
          />
        )}
        {groupByCategory(rows).map(({ category, items }) => (
          <CategoryCard key={category} category={category}>
            {items.map((row) => (
              <EditItemRow
                // Not the item's id, which a row has only while it's on the list.
                key={row.name.toLowerCase()}
                row={row}
                onPress={toggle}
                onQuantityChange={changeQuantity}
                onChangeCategory={openCategories}
              />
            ))}
          </CategoryCard>
        ))}
      </ScrollView>
      {itemChangingCategory && (
        <ChangeCategoryDialog
          itemName={itemChangingCategory.name}
          category={itemChangingCategory.category}
          onSelect={(category) => {
            changeCategory(itemChangingCategory, category);
          }}
          onClose={closeCategories}
        />
      )}
    </>
  );
};

const styles = StyleSheet.create({
  count: {
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  // Lets the empty state fill the screen.
  content: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 16,
  },
});
