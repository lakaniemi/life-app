import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppState, StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";

import { AccountButton } from "@/features/session/account-button";
import { useCurrentUser } from "@/features/session/api";

const currentHour = () => new Date().getHours();

const partOfDay = (hour: number) => {
  if (hour >= 5 && hour < 12) {
    return "morning";
  }
  if (hour >= 12 && hour < 18) {
    return "afternoon";
  }
  return "evening";
};

export const HomeHeader = () => {
  const { t } = useTranslation();
  const currentUser = useCurrentUser();
  const [hour, setHour] = useState(currentHour);

  // Android keeps the app running for days, so the greeting from when Home
  // opened would still be there the next morning.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        setHour(currentHour());
      }
    });
    return () => {
      subscription.remove();
    };
  }, []);

  const greeting = t(`home.greeting.${partOfDay(hour)}`);
  const firstName = currentUser.data?.user.name.trim().split(/\s+/)[0];

  return (
    <View style={styles.header}>
      <Text
        variant="headlineSmall"
        accessibilityRole="header"
        style={styles.greeting}
      >
        {firstName
          ? t("home.greeting.withName", { greeting, name: firstName })
          : greeting}
      </Text>
      <AccountButton />
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  greeting: {
    flex: 1,
  },
});
