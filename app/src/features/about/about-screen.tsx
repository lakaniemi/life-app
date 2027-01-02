import { nativeApplicationVersion, nativeBuildVersion } from "expo-application";
import { useTranslation } from "react-i18next";
import { ScrollView, StyleSheet, View } from "react-native";
import { List, useTheme } from "react-native-paper";

import { useApiVersion } from "@/features/about/api";
import { UpdateRow } from "@/features/app-update/update-row";
import { Screen } from "@/ui/screen";

// As in GitHub's commit lists.
const shortCommitLength = 7;

export const AboutScreen = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <View
          style={[styles.rows, { backgroundColor: colors.elevation.level2 }]}
        >
          <List.Item
            title={t("about.appVersion")}
            description={t("about.versionWithBuild", {
              version: nativeApplicationVersion ?? "?",
              build: nativeBuildVersion ?? "?",
            })}
            left={(props) => <List.Icon {...props} icon="cellphone" />}
          />
          <ApiVersionRow />
          <UpdateRow />
        </View>
      </ScrollView>
    </Screen>
  );
};

// Its loading and error states stay in the row, because the app's version has
// to be readable also when the API is down.
const ApiVersionRow = () => {
  const { t } = useTranslation();
  const { data: version, fetchStatus } = useApiVersion();

  const description = () => {
    if (version !== undefined) {
      return version.slice(0, shortCommitLength);
    }
    return fetchStatus === "fetching"
      ? t("common.loading")
      : t("about.notAvailable");
  };

  return (
    <List.Item
      title={t("about.apiVersion")}
      description={description()}
      left={(props) => <List.Icon {...props} icon="server" />}
    />
  );
};

const styles = StyleSheet.create({
  content: {
    padding: 16,
  },
  rows: {
    borderRadius: 24,
    overflow: "hidden",
  },
});
