import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Button, Checkbox, IconButton, Text } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useActiveFamily } from "@/features/families/active-family";
import {
  useFinishList,
  useOpenShoppingLists,
  type ShoppingListItem,
} from "@/features/shopping/api";
import { itemLabel } from "@/features/shopping/item-label";

type FinishSheetProps = { listId: string; nextListId: string };

// Only asks the question. It closes as soon as it's answered, and the list
// screen below shows the progress and any failure: Android always lets the
// user swipe a sheet away, even while something is being saved.
export const FinishSheet = ({ listId, nextListId }: FinishSheetProps) => {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { id: familyId } = useActiveFamily();
  const lists = useOpenShoppingLists(familyId);
  const finishList = useFinishList(familyId, nextListId);
  // The deselected ones, so that an item added meanwhile starts out selected.
  const [deselectedIds, setDeselectedIds] = useState<string[]>([]);

  const list = lists.data?.shoppingLists.find(({ id }) => id === listId);
  const items = list?.items.filter((item) => !item.ticked) ?? [];
  const selectedItems = items.filter(({ id }) => !deselectedIds.includes(id));

  const toggle = (itemId: string) => {
    setDeselectedIds((ids) =>
      ids.includes(itemId)
        ? ids.filter((id) => id !== itemId)
        : [...ids, itemId],
    );
  };

  const finish = (itemsToMove: ShoppingListItem[]) => {
    finishList.mutate({ listId, itemsToMove });
    router.back();
  };

  return (
    <View style={{ paddingBottom: insets.bottom + 16 }}>
      <View style={styles.title}>
        <Text variant="titleLarge" style={styles.titleText}>
          {t("shopping.finish.question")}
        </Text>
        <IconButton
          icon="close"
          accessibilityLabel={t("common.close")}
          onPress={() => {
            router.back();
          }}
        />
      </View>
      {/* Limited, so that the buttons stay visible below a long list. */}
      <ScrollView style={{ maxHeight: height * 0.5 }} nestedScrollEnabled>
        {items.map((item) => (
          <Checkbox.Item
            key={item.id}
            mode="android"
            position="leading"
            label={itemLabel(item)}
            status={deselectedIds.includes(item.id) ? "unchecked" : "checked"}
            onPress={() => {
              toggle(item.id);
            }}
            style={styles.row}
            labelStyle={styles.label}
          />
        ))}
      </ScrollView>
      <View style={styles.buttons}>
        <Button
          mode="contained"
          disabled={selectedItems.length === 0}
          onPress={() => {
            finish(selectedItems);
          }}
        >
          {t("shopping.finish.move", { count: selectedItems.length })}
        </Button>
        <Button
          onPress={() => {
            finish([]);
          }}
        >
          {t("shopping.finish.moveNothing")}
        </Button>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  title: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 24,
    paddingRight: 8,
    paddingTop: 12,
  },
  titleText: {
    flex: 1,
  },
  // As on the list screen: 48dp high, with the label next to the checkbox.
  row: {
    paddingVertical: 6,
    paddingHorizontal: 16,
  },
  label: {
    textAlign: "left",
  },
  buttons: {
    gap: 8,
    paddingHorizontal: 24,
    paddingTop: 16,
  },
});
