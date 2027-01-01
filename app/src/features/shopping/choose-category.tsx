import { useEffect, useEffectEvent } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, ScrollView, StyleSheet, View } from "react-native";
import { Button, Text } from "react-native-paper";

import type { Category } from "@/features/shopping/categories";
import { CategoryButtons } from "@/features/shopping/category-buttons";

type ChooseCategoryProps = {
  itemLabel: string;
  onSelect: (category: Category) => void;
  onCancel: () => void;
};

export const ChooseCategory = ({
  itemLabel,
  onSelect,
  onCancel,
}: ChooseCategoryProps) => {
  const { t } = useTranslation();
  const cancel = useEffectEvent(onCancel);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        cancel();
        // Handled, so the screen stays open.
        return true;
      },
    );
    return () => {
      subscription.remove();
    };
  }, []);

  return (
    <ScrollView
      // Not "handled", with which a swipe that can't scroll closes the keyboard.
      keyboardShouldPersistTaps="always"
      contentContainerStyle={styles.content}
    >
      <View style={styles.header}>
        <Text
          variant="titleMedium"
          accessibilityLiveRegion="polite"
          style={styles.title}
        >
          {t("shopping.edit.chooseCategory", { item: itemLabel })}
        </Text>
        <Button onPress={onCancel}>{t("common.cancel")}</Button>
      </View>
      <CategoryButtons onSelect={onSelect} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: {
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  title: {
    flex: 1,
  },
});
