import { randomUUID } from "expo-crypto";
import { useRouter } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import {
  Avatar,
  Button,
  Checkbox,
  HelperText,
  Icon,
  ProgressBar,
  Text,
  useTheme,
} from "react-native-paper";

import { errorMessage } from "@/api/error-message";
import { isWaitingForConnection } from "@/api/query-state";
import { useActiveFamily } from "@/features/families/active-family";
import {
  useFinishAttempt,
  useFinishList,
  useOpenShoppingLists,
  useTickItem,
  type ShoppingList,
  type ShoppingListItem,
} from "@/features/shopping/api";
import {
  categories,
  categoryIcons,
  type Category,
} from "@/features/shopping/categories";
import { itemLabel } from "@/features/shopping/item-label";
import { listTitle } from "@/features/shopping/list-title";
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
  // Kept across attempts, so that trying again never creates a second list.
  const [nextListId] = useState(() => randomUUID());
  const isFinished = useFinishAttempt(nextListId)?.status === "success";

  // Not in FinishShopping, which goes away with the list: the lists can reload
  // without it in the same render that finishing succeeds.
  useEffect(() => {
    if (isFinished) {
      router.dismissTo("/");
    }
  }, [isFinished, router]);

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

  if (list === undefined && isFinished) {
    return null;
  }

  if (list === undefined) {
    return (
      <EmptyState
        icon="cart-off"
        title={t("shopping.notOpen.title")}
        description={t("shopping.notOpen.description")}
        action={{
          label: t("shopping.notOpen.goHome"),
          onPress: () => {
            router.dismissTo("/");
          },
        }}
      />
    );
  }

  return (
    <ScrollView
      testID="shopping-list"
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={() => void refresh()}
        />
      }
    >
      {list.items.length === 0 ? (
        <EmptyState icon="cart-outline" title={t("shopping.empty")} />
      ) : (
        <>
          <ListHeader list={list} />
          {groupByCategory(list.items).map(({ category, items }) => (
            <CategoryCard key={category} category={category}>
              {items.map((item) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  onPress={() => {
                    tickItem.mutate({
                      listId,
                      itemId: item.id,
                      ticked: !item.ticked,
                    });
                  }}
                />
              ))}
            </CategoryCard>
          ))}
          {list.items.some((item) => item.ticked) && (
            <FinishShopping list={list} nextListId={nextListId} />
          )}
        </>
      )}
    </ScrollView>
  );
};

type FinishShoppingProps = { list: ShoppingList; nextListId: string };

const FinishShopping = ({ list, nextListId }: FinishShoppingProps) => {
  const { t } = useTranslation();
  const router = useRouter();
  const { id: familyId } = useActiveFamily();
  const finishList = useFinishList(familyId, nextListId);
  // Not finishList's own state: the sheet starts an attempt too, and closes
  // before it's done.
  const attempt = useFinishAttempt(nextListId);
  const isDisabled =
    attempt?.status === "pending" || attempt?.status === "success";

  const finish = () => {
    if (list.items.every((item) => item.ticked)) {
      finishList.mutate({ listId: list.id, itemsToMove: [] });
    } else {
      router.push({
        pathname: "/shopping-lists/[listId]/finish",
        params: { listId: list.id, nextListId },
      });
    }
  };

  return (
    <View>
      <Button
        mode="contained"
        icon="check"
        onPress={finish}
        loading={attempt?.status === "pending"}
        disabled={isDisabled}
      >
        {t("shopping.finish.button")}
      </Button>
      {attempt?.status === "error" && (
        <HelperText type="error" accessibilityLiveRegion="polite">
          {errorMessage(attempt.error)}
        </HelperText>
      )}
    </View>
  );
};

const groupByCategory = (items: ShoppingListItem[]) =>
  categories
    .map((category) => ({
      category,
      items: items.filter((item) => item.category === category),
    }))
    .filter((group) => group.items.length > 0);

const ListHeader = ({ list }: { list: ShoppingList }) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const total = list.items.length;
  const ticked = list.items.filter((item) => item.ticked).length;

  return (
    <View style={styles.header}>
      <Avatar.Icon
        icon="cart-outline"
        size={56}
        color={colors.onPrimaryContainer}
        style={{ backgroundColor: colors.primaryContainer }}
      />
      <View style={styles.headerText}>
        <Text variant="headlineSmall">{listTitle(list)}</Text>
        <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
          {t("shopping.progress", { ticked, total })}
        </Text>
        <ProgressBar progress={ticked / total} style={styles.progress} />
      </View>
    </View>
  );
};

type CategoryCardProps = { category: Category; children: ReactNode };

const CategoryCard = ({ category, children }: CategoryCardProps) => {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <View style={[styles.card, { backgroundColor: colors.elevation.level2 }]}>
      <View style={styles.cardTitle}>
        <Icon
          source={categoryIcons[category]}
          size={20}
          color={colors.primary}
        />
        <Text variant="titleSmall" style={{ color: colors.primary }}>
          {t(`shopping.categories.${category}`)}
        </Text>
      </View>
      {children}
    </View>
  );
};

type ItemRowProps = { item: ShoppingListItem; onPress: () => void };

const ItemRow = ({ item, onPress }: ItemRowProps) => {
  const { colors } = useTheme();

  return (
    <Checkbox.Item
      mode="android"
      position="leading"
      label={itemLabel(item)}
      status={item.ticked ? "checked" : "unchecked"}
      onPress={onPress}
      style={styles.row}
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
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  headerText: {
    flex: 1,
  },
  progress: {
    marginTop: 8,
    borderRadius: 2,
  },
  card: {
    borderRadius: 24,
    overflow: "hidden",
    paddingBottom: 8,
  },
  cardTitle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  // 48dp high, the smallest touch target, with Paper's 36dp checkbox.
  row: {
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  // Paper aligns the label away from a leading checkbox.
  label: {
    textAlign: "left",
  },
  ticked: {
    textDecorationLine: "line-through",
  },
});
