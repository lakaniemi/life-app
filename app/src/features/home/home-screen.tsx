import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet } from "react-native";

import { UpdateBanner } from "@/features/app-update/update-banner";
import { Greeting } from "@/features/home/greeting";
import { ShoppingHomeSection } from "@/features/shopping/home-section";
import { Screen } from "@/ui/screen";

export const HomeScreen = () => {
  const queryClient = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Each section fetches its own data, so Home reloads every query in use
  // instead of knowing theirs.
  const refresh = async () => {
    setIsRefreshing(true);
    await queryClient.refetchQueries({ type: "active" });
    setIsRefreshing(false);
  };

  return (
    <Screen>
      <UpdateBanner />
      <ScrollView
        testID="home"
        // Touches in the name dialog pass through here too. Otherwise the first
        // tap on its buttons only closes the keyboard.
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void refresh()}
          />
        }
      >
        <Greeting />
        <ShoppingHomeSection />
      </ScrollView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  content: {
    paddingVertical: 16,
    gap: 24,
  },
});
