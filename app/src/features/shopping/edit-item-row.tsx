import { StyleSheet, View } from "react-native";
import { Icon, Text, TouchableRipple, useTheme } from "react-native-paper";

type EditItemRowProps = {
  name: string;
  isOnList: boolean;
  onPress: () => void;
};

export const EditItemRow = ({ name, isOnList, onPress }: EditItemRowProps) => {
  const { colors } = useTheme();

  return (
    <TouchableRipple
      accessibilityRole="checkbox"
      accessibilityLabel={name}
      accessibilityState={{ checked: isOnList }}
      onPress={onPress}
      style={isOnList && { backgroundColor: colors.primaryContainer }}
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
  );
};

const styles = StyleSheet.create({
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
