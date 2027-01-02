import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Icon, Text, TouchableRipple, useTheme } from "react-native-paper";

import { useActiveFamily } from "@/features/families/active-family";
import type { ShoppingList } from "@/features/shopping/api";
import { listTitle } from "@/features/shopping/list-title";
import { useStartNewList } from "@/features/shopping/use-start-new-list";
import { NameDialog } from "@/ui/name-dialog";

export const OpenListRow = ({ list }: { list: ShoppingList }) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const title = listTitle(list);
  const params = { listId: list.id };

  return (
    <View style={styles.row}>
      <TouchableRipple
        accessibilityRole="button"
        onPress={() => {
          router.push({ pathname: "/shopping-lists/[listId]", params });
        }}
        style={styles.open}
      >
        <View style={styles.content}>
          <View
            style={[
              styles.icon,
              { backgroundColor: colors.secondaryContainer },
            ]}
          >
            <Icon source="cart-outline" size={24} color={colors.primary} />
          </View>
          <View style={styles.text}>
            <Text variant="titleMedium">{title}</Text>
            <Text
              variant="bodyMedium"
              style={{ color: colors.onSurfaceVariant }}
            >
              {t("shopping.lists.items", { count: list.items.length })}
            </Text>
          </View>
        </View>
      </TouchableRipple>
      <TouchableRipple
        accessibilityRole="button"
        accessibilityLabel={t("shopping.lists.edit", { list: title })}
        onPress={() => {
          router.push({ pathname: "/shopping-lists/[listId]/edit", params });
        }}
        style={styles.edit}
      >
        <Icon source="pencil-outline" size={24} color={colors.primary} />
      </TouchableRipple>
    </View>
  );
};

export const NoOpenLists = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <View style={styles.content}>
      <View style={[styles.icon, { backgroundColor: colors.surfaceVariant }]}>
        <Icon source="cart-outline" size={24} color={colors.onSurfaceVariant} />
      </View>
      <View style={styles.text}>
        <Text variant="titleMedium">{t("shopping.lists.noneOpen.title")}</Text>
        <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
          {t("shopping.lists.noneOpen.description")}
        </Text>
      </View>
    </View>
  );
};

export const NewListRow = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { id: familyId } = useActiveFamily();
  const startNewList = useStartNewList(familyId);
  const [isNaming, setIsNaming] = useState(false);

  return (
    <>
      <TouchableRipple
        accessibilityRole="button"
        onPress={() => {
          setIsNaming(true);
        }}
      >
        <View style={styles.content}>
          <View style={styles.icon}>
            <Icon source="plus" size={24} color={colors.primary} />
          </View>
          <Text
            variant="titleMedium"
            style={[styles.text, { color: colors.primary }]}
          >
            {t("shopping.lists.newList")}
          </Text>
        </View>
      </TouchableRipple>
      {isNaming && (
        <NameDialog
          title={t("shopping.lists.newList")}
          label={t("shopping.lists.name")}
          initialName=""
          autoCapitalize="sentences"
          saveLabel={t("shopping.lists.create")}
          onSave={startNewList}
          onSkip={() => {
            startNewList();
          }}
          onClose={() => {
            setIsNaming(false);
          }}
        />
      )}
    </>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
  },
  open: {
    flex: 1,
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    minHeight: 64,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    flex: 1,
  },
  edit: {
    width: 64,
    alignItems: "center",
    justifyContent: "center",
  },
});
