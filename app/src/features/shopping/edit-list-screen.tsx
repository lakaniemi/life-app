import { randomUUID } from "expo-crypto";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Keyboard,
  ScrollView,
  StyleSheet,
  View,
  type TextInputInstance,
} from "react-native";
import { Button, Icon, Text, useTheme } from "react-native-paper";

import { errorMessage } from "@/api/error-message";
import { isWaitingForConnection } from "@/api/query-state";
import { useActiveFamily } from "@/features/families/active-family";
import { AddItemField } from "@/features/shopping/add-item-field";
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
import { ChooseCategory } from "@/features/shopping/choose-category";
import { EditItemRow } from "@/features/shopping/edit-item-row";
import { editRows, type EditRow } from "@/features/shopping/edit-rows";
import { isSameName, itemLabel } from "@/features/shopping/items";
import { ListNotOpen } from "@/features/shopping/list-not-open";
import { parseItemText } from "@/features/shopping/parse-item-text";
import { useTemporaryMessage } from "@/features/shopping/use-temporary-message";
import { EmptyState } from "@/ui/empty-state";
import { ErrorState } from "@/ui/error-state";
import { LoadingState } from "@/ui/loading-state";
import { Screen } from "@/ui/screen";
import { useKeyboardHeight } from "@/ui/use-keyboard-height";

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
  const keyboardHeight = useKeyboardHeight();
  const { message, showMessage } = useTemporaryMessage();
  const fieldRef = useRef<TextInputInstance>(null);
  const [text, setText] = useState("");
  // React Compiler can't see what parseItemText does, or whether its result is
  // modified later. To be safe, it would make a new pressRow on every render,
  // and every row would render again. With useMemo, it trusts the result.
  const { name: enteredName, quantity: enteredQuantity } = useMemo(
    () => parseItemText(text),
    [text],
  );
  const [isChoosingCategory, setIsChoosingCategory] = useState(false);
  const [changingCategoryId, setChangingCategoryId] = useState<string>();
  const [removedRows, setRemovedRows] = useState<EditRow[]>([]);

  const rows = editRows(list.items, suggestions, removedRows);
  const isFiltering = enteredName !== "";
  const enteredLabel = itemLabel({
    name: enteredName,
    quantity: enteredQuantity ?? 1,
  });
  const exactMatch = rows.find(({ name }) => isSameName(name, enteredName));
  const isNewName = isFiltering && exactMatch === undefined;
  const visibleRows = rows.filter(({ name }) =>
    name.toLowerCase().includes(enteredName.toLowerCase()),
  );

  // Looked up on every render, so that the dialog closes if someone else
  // removes the item.
  const itemChangingCategory = list.items.find(
    ({ id }) => id === changingCategoryId,
  );

  const changeText = (newText: string) => {
    setText(newText);
    setIsChoosingCategory(false);
  };

  const add = ({ name, category }: EditRow, quantity: number) => {
    addItem({
      listId: list.id,
      item: { id: randomUUID(), name, category, quantity, ticked: false },
    });
  };

  const changeQuantity = (item: ShoppingListItem, quantity: number) => {
    changeItem({ listId: list.id, itemId: item.id, changes: { quantity } });
  };

  const addEntered = (row: EditRow) => {
    const { name, item } = row;
    const quantity = enteredQuantity ?? 1;
    if (item) {
      changeQuantity(item, quantity);
      showMessage(t("shopping.edit.quantityChanged", { name, quantity }));
    } else {
      add(row, quantity);
      showMessage(
        t("shopping.edit.added", { item: itemLabel({ name, quantity }) }),
      );
    }
    changeText("");
  };

  const submit = () => {
    if (isNewName) {
      // The categories only fit on the screen without the keyboard.
      Keyboard.dismiss();
      setIsChoosingCategory(true);
    } else if (exactMatch?.item && enteredQuantity === undefined) {
      showMessage(t("shopping.edit.alreadyOnList", { name: exactMatch.name }));
      changeText("");
    } else if (exactMatch) {
      addEntered(exactMatch);
    }
  };

  const pressRow = (row: EditRow) => {
    const { name, category, item } = row;
    if (isFiltering && (!item || enteredQuantity !== undefined)) {
      addEntered(row);
    } else if (item) {
      removeItem({ listId: list.id, itemId: item.id });
      setRemovedRows((removed) => [
        ...removed.filter((other) => !isSameName(other.name, name)),
        { name, category },
      ]);
      if (isFiltering) {
        showMessage(t("shopping.edit.removed", { name }));
        changeText("");
      }
    } else {
      add(row, 1);
    }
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
      showMessage(
        t("shopping.edit.moved", {
          name: item.name,
          category: t(`shopping.categories.${category}`),
        }),
      );
    }
  };

  return (
    <View style={[styles.editor, { paddingBottom: keyboardHeight }]}>
      <AddItemField
        ref={fieldRef}
        text={text}
        onChangeText={changeText}
        onSubmit={submit}
      />
      <View style={styles.status}>
        {message && <Icon source="check" size={18} color={colors.primary} />}
        <Text
          variant="labelLarge"
          accessibilityLiveRegion="polite"
          style={[
            styles.statusText,
            { color: message ? colors.primary : colors.onSurfaceVariant },
          ]}
        >
          {message ?? t("shopping.edit.count", { total: list.items.length })}
        </Text>
      </View>
      {isNewName && isChoosingCategory ? (
        <ChooseCategory
          itemLabel={enteredLabel}
          onSelect={(category) => {
            addEntered({ name: enteredName, category });
            fieldRef.current?.focus();
          }}
          onCancel={() => {
            setIsChoosingCategory(false);
            fieldRef.current?.focus();
          }}
        />
      ) : (
        <ScrollView
          // Otherwise the first tap on a row only closes the keyboard.
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.content}
        >
          {isNewName && (
            <Button mode="contained-tonal" icon="plus" onPress={submit}>
              {t("shopping.edit.addNew", { item: enteredLabel })}
            </Button>
          )}
          {rows.length === 0 && !isNewName && (
            <EmptyState
              icon="cart-outline"
              title={t("shopping.edit.noRows.title")}
              description={t("shopping.edit.noRows.description")}
            />
          )}
          {groupByCategory(visibleRows).map(({ category, items }) => (
            <CategoryCard key={category} category={category}>
              {items.map((row) => (
                <EditItemRow
                  // Not the item's id, which a row has only while it's on the list.
                  key={row.name.toLowerCase()}
                  row={row}
                  onPress={pressRow}
                  onQuantityChange={changeQuantity}
                  onChangeCategory={openCategories}
                />
              ))}
            </CategoryCard>
          ))}
        </ScrollView>
      )}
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
    </View>
  );
};

const styles = StyleSheet.create({
  editor: {
    flex: 1,
  },
  status: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  statusText: {
    flexShrink: 1,
  },
  // Lets the empty state fill the screen.
  content: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 16,
  },
});
