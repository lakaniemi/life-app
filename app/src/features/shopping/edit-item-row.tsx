import { StyleSheet, View } from "react-native";
import { Icon, Text, TouchableRipple, useTheme } from "react-native-paper";
import Animated from "react-native-reanimated";

import type { EditRow } from "@/features/shopping/edit-rows";

type EditItemRowProps = { row: EditRow; onPress: (row: EditRow) => void };

export const EditItemRow = ({ row, onPress }: EditItemRowProps) => {
  const { colors } = useTheme();
  const { name } = row;
  const isOnList = row.item !== undefined;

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
        accessibilityRole="checkbox"
        accessibilityLabel={name}
        accessibilityState={{ checked: isOnList }}
        onPress={() => {
          onPress(row);
        }}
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
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  background: {
    transitionProperty: "backgroundColor",
    transitionDuration: 200,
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
});
