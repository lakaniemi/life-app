import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Icon, Text, useTheme } from "react-native-paper";

import { categoryIcons, type Category } from "@/features/shopping/categories";

type CategoryCardProps = { category: Category; children: ReactNode };

export const CategoryCard = ({ category, children }: CategoryCardProps) => {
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

const styles = StyleSheet.create({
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
});
