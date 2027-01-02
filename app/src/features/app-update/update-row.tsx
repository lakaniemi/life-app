import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Button, List, Text } from "react-native-paper";

import { useUpdateCheck } from "@/features/app-update/latest-release";
import { latestReleaseUrl } from "@/lib/config";

export const UpdateRow = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const { data: check, fetchStatus, refetch } = useUpdateCheck();

  // A development build has no releases to compare with.
  if (latestReleaseUrl === undefined) {
    return (
      <List.Item
        title={t("appUpdate.updates")}
        description={t("appUpdate.notInDevelopment")}
        left={(props) => <List.Icon {...props} icon="cellphone-arrow-down" />}
      />
    );
  }

  const statusText = () => {
    if (fetchStatus === "fetching") {
      return t("appUpdate.checking");
    }
    // Offline, the check is paused rather than failed.
    if (fetchStatus === "paused" || !check || check.status === "failed") {
      return t("appUpdate.checkFailed");
    }
    return check.status === "available"
      ? t("appUpdate.versionAvailable", { version: check.release.version })
      : t("appUpdate.upToDate");
  };

  const canInstall = fetchStatus === "idle" && check?.status === "available";

  return (
    <View>
      <List.Item
        title={t("appUpdate.updates")}
        description={({ color, fontSize }) => (
          <Text accessibilityLiveRegion="polite" style={{ color, fontSize }}>
            {statusText()}
          </Text>
        )}
        left={(props) => <List.Icon {...props} icon="cellphone-arrow-down" />}
      />
      {canInstall ? (
        <Button
          mode="contained"
          onPress={() => {
            router.push("/update");
          }}
          style={styles.button}
        >
          {t("appUpdate.install")}
        </Button>
      ) : (
        <Button
          mode="outlined"
          disabled={fetchStatus === "fetching"}
          onPress={() => void refetch()}
          style={styles.button}
        >
          {t("appUpdate.check")}
        </Button>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  // Starts where the row's text does, after the icon.
  button: {
    alignSelf: "flex-start",
    marginStart: 56,
    marginBottom: 16,
  },
});
