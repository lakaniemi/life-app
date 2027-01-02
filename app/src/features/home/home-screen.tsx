import { ScrollView, StyleSheet } from "react-native";

import { UpdateBanner } from "@/features/app-update/update-banner";
import { Greeting } from "@/features/home/greeting";
import { ShoppingHomeSection } from "@/features/shopping/home-section";
import { Screen } from "@/ui/screen";

export const HomeScreen = () => (
  <Screen>
    <UpdateBanner />
    <ScrollView contentContainerStyle={styles.content}>
      <Greeting />
      <ShoppingHomeSection />
    </ScrollView>
  </Screen>
);

const styles = StyleSheet.create({
  content: {
    paddingVertical: 16,
    gap: 24,
  },
});
