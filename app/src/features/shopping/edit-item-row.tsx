import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import {
  Icon,
  IconButton,
  Text,
  TouchableRipple,
  useTheme,
} from "react-native-paper";
import Animated from "react-native-reanimated";

import type { ShoppingListItem } from "@/features/shopping/api";
import type { EditRow } from "@/features/shopping/edit-rows";
import { useUnsavedQuantity } from "@/features/shopping/use-unsaved-quantity";

const maxQuantity = 99;

type EditItemRowProps = {
  row: EditRow;
  onPress: (row: EditRow) => void;
  onQuantityChange: (item: ShoppingListItem, quantity: number) => void;
  onChangeCategory: (item: ShoppingListItem) => void;
};

export const EditItemRow = ({
  row,
  onPress,
  onQuantityChange,
  onChangeCategory,
}: EditItemRowProps) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { name, item } = row;
  const isOnList = item !== undefined;
  const { quantity, setQuantity, discard } = useUnsavedQuantity(
    item?.quantity,
    (newQuantity) => {
      if (item) {
        onQuantityChange(item, newQuantity);
      }
    },
  );
  const changeCategory =
    item &&
    (() => {
      onChangeCategory(item);
    });

  return (
    <Animated.View
      style={[
        styles.background,
        {
          // The card's color, because a fade from transparent goes through black.
          backgroundColor: isOnList
            ? colors.primaryContainer
            : colors.elevation.level2,
        },
      ]}
    >
      <TouchableRipple
        style={styles.pressable}
        accessibilityRole="checkbox"
        accessibilityLabel={name}
        accessibilityState={{ checked: isOnList }}
        onPress={() => {
          // Otherwise it would be saved after the item is removed.
          discard();
          onPress(row);
        }}
        onLongPress={changeCategory}
        // Screen readers can't discover a long press.
        accessibilityActions={
          changeCategory && [
            {
              name: "changeCategory",
              label: t("shopping.edit.changeCategory"),
            },
          ]
        }
        onAccessibilityAction={changeCategory}
      >
        <View style={styles.content}>
          <Icon
            source={isOnList ? "check-circle" : "plus-circle-outline"}
            size={24}
            color={isOnList ? colors.primary : colors.outline}
          />
          <Text
            variant="bodyLarge"
            style={[
              styles.name,
              {
                color: isOnList
                  ? colors.onPrimaryContainer
                  : colors.onSurfaceVariant,
              },
            ]}
          >
            {name}
          </Text>
        </View>
      </TouchableRipple>
      {/* Not inside the pressable, which would hide it from screen readers. */}
      {quantity !== undefined && (
        <QuantityStepper
          name={name}
          quantity={quantity}
          onChange={setQuantity}
        />
      )}
    </Animated.View>
  );
};

type QuantityStepperProps = {
  name: string;
  quantity: number;
  onChange: (quantity: number) => void;
};

const QuantityStepper = ({
  name,
  quantity,
  onChange,
}: QuantityStepperProps) => {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <View style={styles.stepper}>
      <IconButton
        icon="minus"
        size={20}
        iconColor={colors.onPrimaryContainer}
        accessibilityLabel={t("shopping.edit.decreaseQuantity", { name })}
        disabled={quantity <= 1}
        onPress={() => {
          onChange(quantity - 1);
        }}
      />
      <Text
        variant="titleMedium"
        accessibilityLabel={t("shopping.edit.quantity", { quantity })}
        accessibilityLiveRegion="polite"
        style={[styles.quantity, { color: colors.onPrimaryContainer }]}
      >
        {quantity}
      </Text>
      <IconButton
        icon="plus"
        size={20}
        iconColor={colors.onPrimaryContainer}
        accessibilityLabel={t("shopping.edit.increaseQuantity", { name })}
        disabled={quantity >= maxQuantity}
        onPress={() => {
          onChange(quantity + 1);
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  background: {
    flexDirection: "row",
    alignItems: "center",
    transitionProperty: "backgroundColor",
    transitionDuration: 200,
  },
  pressable: {
    flex: 1,
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  name: {
    flex: 1,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
  },
  // Wide enough for two digits, so that the buttons stay where they are.
  quantity: {
    minWidth: 24,
    textAlign: "center",
  },
});
