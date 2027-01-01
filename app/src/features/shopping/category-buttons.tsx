import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Icon, Text, TouchableRipple, useTheme } from "react-native-paper";

import {
  categories,
  categoryIcons,
  type Category,
} from "@/features/shopping/categories";

type CategoryButtonsProps = {
  selected?: Category;
  onSelect: (category: Category) => void;
};

export const CategoryButtons = ({
  selected,
  onSelect,
}: CategoryButtonsProps) => (
  <View style={styles.buttons}>
    {categories.map((category) => (
      <CategoryButton
        key={category}
        category={category}
        isSelected={category === selected}
        onPress={() => {
          onSelect(category);
        }}
      />
    ))}
  </View>
);

type CategoryButtonProps = {
  category: Category;
  isSelected: boolean;
  onPress: () => void;
};

const CategoryButton = ({
  category,
  isSelected,
  onPress,
}: CategoryButtonProps) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const label = t(`shopping.categories.${category}`);
  const contentColor = isSelected ? colors.onPrimary : colors.onSurfaceVariant;

  return (
    <TouchableRipple
      borderless
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: isSelected }}
      onPress={onPress}
      style={[
        styles.button,
        {
          backgroundColor: isSelected ? colors.primary : colors.surfaceVariant,
        },
      ]}
    >
      <View style={styles.content}>
        <Icon
          source={isSelected ? "check" : categoryIcons[category]}
          size={20}
          color={contentColor}
        />
        <Text
          variant="bodyMedium"
          style={[styles.label, { color: contentColor }]}
        >
          {label}
        </Text>
      </View>
    </TouchableRipple>
  );
};

const styles = StyleSheet.create({
  buttons: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  // Two columns: a third button doesn't fit on the row, and the two grow to
  // fill it.
  button: {
    flexBasis: "40%",
    flexGrow: 1,
    justifyContent: "center",
    borderRadius: 12,
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  label: {
    flex: 1,
  },
});
