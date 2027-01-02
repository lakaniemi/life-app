import { useState } from "react";
import { useTranslation } from "react-i18next";
import { RefreshControl, ScrollView, StyleSheet } from "react-native";

import { errorMessage } from "@/api/error-message";
import { isWaitingForConnection } from "@/api/query-state";
import { useActiveFamily } from "@/features/families/active-family";
import { useOpenShoppingLists } from "@/features/shopping/api";
import {
  NewListRow,
  NoOpenLists,
  OpenListRow,
} from "@/features/shopping/list-rows";
import { ErrorState } from "@/ui/error-state";
import { LoadingState } from "@/ui/loading-state";
import { Screen } from "@/ui/screen";

export const ShoppingListsScreen = () => (
  <Screen>
    <OpenLists />
  </Screen>
);

const OpenLists = () => {
  const { t } = useTranslation();
  const { id: familyId } = useActiveFamily();
  const lists = useOpenShoppingLists(familyId);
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

  return (
    <ScrollView
      testID="shopping-lists"
      // Touches in the name dialog pass through here too. Otherwise the first
      // tap on its buttons only closes the keyboard.
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={() => void refresh()}
        />
      }
    >
      {lists.data.shoppingLists.length === 0 && <NoOpenLists />}
      {lists.data.shoppingLists.map((list) => (
        <OpenListRow key={list.id} list={list} />
      ))}
      <NewListRow />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: {
    paddingVertical: 8,
  },
});
