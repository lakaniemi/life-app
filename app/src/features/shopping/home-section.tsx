import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Button, Text, useTheme } from "react-native-paper";

import { errorMessage } from "@/api/error-message";
import { isWaitingForConnection } from "@/api/query-state";
import { useActiveFamily } from "@/features/families/active-family";
import { useOpenShoppingLists } from "@/features/shopping/api";
import {
  NewListRow,
  NoOpenLists,
  OpenListRow,
} from "@/features/shopping/list-rows";
import { useStartNewList } from "@/features/shopping/use-start-new-list";
import { ErrorState } from "@/ui/error-state";
import { LoadingState } from "@/ui/loading-state";

const maxLists = 2;

export const ShoppingHomeSection = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <View
      style={[styles.section, { backgroundColor: colors.elevation.level1 }]}
    >
      <View style={styles.heading}>
        <Text
          variant="titleMedium"
          accessibilityRole="header"
          style={styles.title}
        >
          {t("shopping.lists.title")}
        </Text>
        <ShowAllButton />
      </View>
      <NewestLists />
    </View>
  );
};

const ShowAllButton = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const { id: familyId } = useActiveFamily();
  const total = useOpenShoppingLists(familyId).data?.shoppingLists.length ?? 0;

  if (total <= maxLists) {
    return null;
  }

  return (
    <Button
      onPress={() => {
        router.push("/shopping-lists");
      }}
    >
      {t("shopping.lists.showAll", { total })}
    </Button>
  );
};

const NewestLists = () => {
  const { t } = useTranslation();
  const { id: familyId } = useActiveFamily();
  const lists = useOpenShoppingLists(familyId);
  const startNewList = useStartNewList(familyId);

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
    <>
      {lists.data.shoppingLists.length === 0 && <NoOpenLists />}
      {lists.data.shoppingLists.slice(0, maxLists).map((list) => (
        <OpenListRow key={list.id} list={list} />
      ))}
      <NewListRow onPress={startNewList} />
    </>
  );
};

const styles = StyleSheet.create({
  section: {
    paddingVertical: 12,
  },
  // As high with the button as without it.
  heading: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    marginBottom: 8,
    paddingLeft: 16,
    paddingRight: 4,
  },
  title: {
    flex: 1,
    fontSize: 20,
    lineHeight: 28,
  },
});
