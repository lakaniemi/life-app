import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { UpdateBanner } from "@/features/app-update/update-banner";
import { HomeHeader } from "@/features/home/home-header";
import { ShoppingHomeSection } from "@/features/shopping/home-section";
import { Screen } from "@/ui/screen";

// Home has no native header, so it keeps clear of the status bar itself.
export const HomeScreen = () => {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.home,
        { backgroundColor: colors.background, paddingTop: insets.top },
      ]}
    >
      <Screen>
        <UpdateBanner />
        <ScrollView contentContainerStyle={styles.content}>
          <HomeHeader />
          <ShoppingHomeSection />
        </ScrollView>
      </Screen>
    </View>
  );
};

const styles = StyleSheet.create({
  home: {
    flex: 1,
  },
  content: {
    paddingVertical: 16,
    gap: 24,
  },
});
