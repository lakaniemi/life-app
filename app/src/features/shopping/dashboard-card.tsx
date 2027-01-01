import { randomUUID } from "expo-crypto";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Button, Icon, Text, useTheme } from "react-native-paper";

import { errorMessage } from "@/api/error-message";
import { isWaitingForConnection } from "@/api/query-state";
import { useActiveFamily } from "@/features/families/active-family";
import {
  useCreateList,
  useOpenShoppingLists,
  type ShoppingList,
} from "@/features/shopping/api";
import { listTitle } from "@/features/shopping/list-title";
import { ErrorState } from "@/ui/error-state";
import { LoadingState } from "@/ui/loading-state";

export const ShoppingDashboardCard = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <View style={[styles.card, { backgroundColor: colors.elevation.level2 }]}>
      <View style={styles.cardTitle}>
        <Icon source="cart-outline" size={24} color={colors.primary} />
        <Text variant="titleMedium" style={{ color: colors.primary }}>
          {t("shopping.card.title")}
        </Text>
      </View>
      <OpenLists />
    </View>
  );
};

const OpenLists = () => {
  const { t } = useTranslation();
  const { id: familyId } = useActiveFamily();
  const lists = useOpenShoppingLists(familyId);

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

  const { shoppingLists } = lists.data;

  if (shoppingLists.length === 0) {
    return <CreateListButton />;
  }

  return shoppingLists.map((list) => <OpenList key={list.id} list={list} />);
};

const CreateListButton = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const { id: familyId } = useActiveFamily();
  const createList = useCreateList(familyId);

  const create = () => {
    const listId = randomUUID();
    createList.mutate({ id: listId, createdAt: new Date().toISOString() });
    router.push({
      pathname: "/shopping-lists/[listId]/edit",
      params: { listId },
    });
  };

  return (
    <Button mode="contained" icon="plus" onPress={create}>
      {t("shopping.card.createList")}
    </Button>
  );
};

const OpenList = ({ list }: { list: ShoppingList }) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const params = { listId: list.id };

  return (
    <View style={styles.list}>
      <View>
        <Text variant="titleLarge">{listTitle(list)}</Text>
        <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
          {t("shopping.card.items", { count: list.items.length })}
        </Text>
      </View>
      <View style={styles.actions}>
        <Button
          mode="contained"
          onPress={() => {
            router.push({ pathname: "/shopping-lists/[listId]", params });
          }}
        >
          {t("shopping.card.open")}
        </Button>
        <Button
          mode="contained-tonal"
          onPress={() => {
            router.push({ pathname: "/shopping-lists/[listId]/edit", params });
          }}
        >
          {t("shopping.edit.title")}
        </Button>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    padding: 16,
    gap: 16,
  },
  cardTitle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  list: {
    gap: 12,
  },
  // Wraps at large text sizes.
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
});
