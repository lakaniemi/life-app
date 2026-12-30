import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { RefreshControl, SectionList, StyleSheet } from "react-native";
import { Checkbox, List, useTheme } from "react-native-paper";

import { errorMessage } from "@/api/error-message";
import { isWaitingForConnection } from "@/api/query-state";
import { useActiveFamily } from "@/features/families/active-family";
import {
  useOpenShoppingLists,
  useTickItem,
  type ShoppingListItem,
} from "@/features/shopping/api";
import { categories } from "@/features/shopping/categories";
import { EmptyState } from "@/ui/empty-state";
import { ErrorState } from "@/ui/error-state";
import { LoadingState } from "@/ui/loading-state";
import { Screen } from "@/ui/screen";

export const ShoppingListScreen = ({ listId }: { listId: string }) => (
  <Screen>
    <ShoppingListContent listId={listId} />
  </Screen>
);

const ShoppingListContent = ({ listId }: { listId: string }) => {
  const { t } = useTranslation();
  const router = useRouter();
  const { id: familyId } = useActiveFamily();
  const lists = useOpenShoppingLists(familyId);
  const tickItem = useTickItem(familyId);
  // Not the query's isRefetching, which is also true for silent background
  // refetches.
  const [isRefreshing, setIsRefreshing] = useState(false);

  const refresh = async () => {
    setIsRefreshing(true);
    await lists.refetch();
    setIsRefreshing(false);
  };

  if (isWaitingForConnection(lists)) {
    return <ErrorState message={t("errors.offline")} />;
  }

  if (lists.isPending) {
    return <LoadingState />;
  }

  if (lists.isLoadingError) {
    return (
      <ErrorState
        message={errorMessage(lists.error)}
        onRetry={() => void lists.refetch()}
      />
    );
  }

  const list = lists.data.shoppingLists.find(({ id }) => id === listId);

  if (list === undefined) {
    return (
      <EmptyState
        icon="cart-off"
        title={t("shopping.notOpen.title")}
        description={t("shopping.notOpen.description")}
        action={{
          label: t("shopping.notOpen.goHome"),
          onPress: () => router.dismissTo("/"),
        }}
      />
    );
  }

  return (
    <SectionList
      testID="shopping-list"
      contentContainerStyle={styles.content}
      sections={groupByCategory(list.items)}
      keyExtractor={(item) => item.id}
      renderSectionHeader={({ section }) => (
        <List.Subheader>
          {t(`shopping.categories.${section.category}`)}
        </List.Subheader>
      )}
      renderItem={({ item }) => (
        <ItemRow
          item={item}
          onPress={() =>
            tickItem.mutate({ listId, itemId: item.id, ticked: !item.ticked })
          }
        />
      )}
      ListEmptyComponent={
        <EmptyState
          icon="cart-outline"
          title={t("shopping.empty.title")}
          description={t("shopping.empty.description")}
        />
      }
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={() => void refresh()}
        />
      }
    />
  );
};

const groupByCategory = (items: ShoppingListItem[]) =>
  categories
    .map((category) => ({
      category,
      data: items.filter((item) => item.category === category),
    }))
    .filter(({ data }) => data.length > 0);

type ItemRowProps = { item: ShoppingListItem; onPress: () => void };

const ItemRow = ({ item, onPress }: ItemRowProps) => {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <Checkbox.Item
      mode="android"
      position="leading"
      label={
        item.quantity > 1
          ? t("shopping.itemWithQuantity", {
              quantity: item.quantity,
              name: item.name,
            })
          : item.name
      }
      status={item.ticked ? "checked" : "unchecked"}
      onPress={onPress}
      labelStyle={[
        styles.label,
        item.ticked && [styles.ticked, { color: colors.onSurfaceVariant }],
      ]}
    />
  );
};

const styles = StyleSheet.create({
  // Lets the empty state fill the screen.
  content: {
    flexGrow: 1,
  },
  // Paper aligns the label away from a leading checkbox.
  label: {
    textAlign: "left",
    marginStart: 8,
  },
  ticked: {
    textDecorationLine: "line-through",
  },
});
