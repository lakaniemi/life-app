import { StyleSheet, View } from "react-native";
import { Icon, useTheme } from "react-native-paper";

// Composed from icons, so that it follows the theme.
export const FamilyIllustration = () => {
  const { colors } = useTheme();
  // A ring that sets the circle apart from the house behind it.
  const person = [styles.person, { borderColor: colors.background }];

  return (
    <View
      style={styles.container}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View
        style={[styles.house, { backgroundColor: colors.primaryContainer }]}
      >
        <Icon
          source="home-heart"
          size={104}
          color={colors.onPrimaryContainer}
        />
      </View>
      <View
        style={[
          person,
          styles.left,
          { backgroundColor: colors.tertiaryContainer },
        ]}
      >
        <Icon source="account" size={40} color={colors.onTertiaryContainer} />
      </View>
      <View
        style={[
          person,
          styles.right,
          { backgroundColor: colors.secondaryContainer },
        ]}
      >
        <Icon source="account" size={40} color={colors.onSecondaryContainer} />
      </View>
      <View style={[person, styles.child, { backgroundColor: colors.primary }]}>
        <Icon source="human-child" size={28} color={colors.onPrimary} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: 232,
    height: 184,
    alignItems: "center",
  },
  house: {
    width: 168,
    height: 168,
    borderRadius: 84,
    alignItems: "center",
    justifyContent: "center",
  },
  person: {
    position: "absolute",
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  left: {
    left: 0,
    top: 88,
  },
  right: {
    right: 0,
    top: 64,
  },
  child: {
    width: 56,
    height: 56,
    right: 48,
    bottom: 0,
  },
});
