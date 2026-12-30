import {
  notifyManager,
  onlineManager,
  useQueryClient,
} from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Icon, Text, useTheme } from "react-native-paper";

import { shouldPersistQuery } from "@/api/query-client";

const subscribeToOnline = (onChange: () => void) =>
  onlineManager.subscribe(onChange);
const isOnline = () => onlineManager.isOnline();

// Hidden with nothing cached, where the screen's own offline message says so.
export const OfflineBanner = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const queryCache = useQueryClient().getQueryCache();
  const online = useSyncExternalStore(subscribeToOnline, isOnline);
  const hasCachedData = useSyncExternalStore(
    // A component's first useQuery adds its query to the cache while it
    // renders. batchCalls defers our update until after that render, as
    // TanStack's own useIsFetching does.
    (onChange) => {
      const notify = notifyManager.batchCalls(onChange);
      return queryCache.subscribe(({ type }) => {
        if (type === "added" || type === "removed" || type === "updated") {
          notify();
        }
      });
    },
    // What is persisted is what a cold start offline shows, so the same check
    // decides what counts as cached data.
    () => queryCache.findAll().some(shouldPersistQuery),
  );

  if (online || !hasCachedData) {
    return null;
  }

  return (
    <View
      style={[styles.container, { backgroundColor: colors.surfaceVariant }]}
      accessibilityLiveRegion="polite"
    >
      <Icon
        source="cloud-off-outline"
        size={18}
        color={colors.onSurfaceVariant}
      />
      <Text variant="labelLarge" style={{ color: colors.onSurfaceVariant }}>
        {t("offline.banner")}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
});
