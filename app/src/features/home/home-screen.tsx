import { ScrollView, StyleSheet } from "react-native";

import { UpdateBanner } from "@/features/app-update/update-banner";
import { ShoppingDashboardCard } from "@/features/shopping/dashboard-card";
import { Screen } from "@/ui/screen";

export const HomeScreen = () => (
  <Screen>
    <UpdateBanner />
    <ScrollView contentContainerStyle={styles.cards}>
      <ShoppingDashboardCard />
    </ScrollView>
  </Screen>
);

const styles = StyleSheet.create({
  cards: {
    padding: 16,
    gap: 16,
  },
});
