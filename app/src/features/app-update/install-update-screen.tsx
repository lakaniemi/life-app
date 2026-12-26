import { nativeApplicationVersion } from "expo-application";
import { useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Linking, StyleSheet, View } from "react-native";
import { Button, Icon, ProgressBar, Text, useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { latestApkUrl } from "@/lib/config";
import {
  useApkInstall,
  type ApkInstallState,
} from "@/features/app-update/install-apk";
import { useNewerRelease } from "@/features/app-update/latest-release";
import { Screen } from "@/ui/screen";

type InstallUpdateScreenProps = {
  // Replaces the whole app (UpdateGate) rather than being opened from the
  // banner.
  required?: boolean;
};

// From the banner the user already pressed Install, so the download starts at
// once. When required, it waits, so nothing is downloaded, perhaps over mobile
// data, before the user asks.
export const InstallUpdateScreen = ({
  required = false,
}: InstallUpdateScreenProps) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { data: release } = useNewerRelease();
  const { state, install } = useApkInstall();

  useEffect(() => {
    if (!required) {
      void install();
    }
  }, [required, install]);

  const content = (
    <>
      <Icon source="cellphone-arrow-down" size={48} color={colors.primary} />
      {required && (
        <>
          <Text variant="headlineSmall" style={styles.text}>
            {t("updateRequired.title")}
          </Text>
          <Text variant="bodyLarge" style={styles.text}>
            {t("updateRequired.body")}
          </Text>
        </>
      )}
      {release && (
        <Text variant="bodyMedium" style={styles.text}>
          {t("appUpdate.versions", {
            current: nativeApplicationVersion ?? "?",
            latest: release.version,
          })}
        </Text>
      )}

      <InstallStateView state={state} onInstall={() => void install()} />
    </>
  );

  return required ? (
    <FullScreen>{content}</FullScreen>
  ) : (
    <Screen style={styles.content}>{content}</Screen>
  );
};

// Outside any navigator, so it has no header and handles both insets itself.
const FullScreen = ({ children }: { children: ReactNode }) => {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.content,
        styles.fullScreen,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
        },
      ]}
    >
      {children}
    </View>
  );
};

type InstallStateViewProps = {
  state: ApkInstallState;
  onInstall: () => void;
};

const InstallStateView = ({ state, onInstall }: InstallStateViewProps) => {
  const { t } = useTranslation();

  switch (state.status) {
    case "idle":
      return (
        <Button mode="contained" onPress={onInstall}>
          {t("appUpdate.install")}
        </Button>
      );
    case "downloading":
      return (
        <View style={styles.progress}>
          <ProgressBar
            indeterminate={state.progress === undefined}
            progress={state.progress ?? 0}
          />
          <Text variant="bodyMedium" style={styles.text}>
            {state.progress === undefined
              ? t("appUpdate.downloading")
              : t("appUpdate.downloadingProgress", {
                  percent: Math.round(state.progress * 100),
                })}
          </Text>
        </View>
      );
    case "failed":
      return (
        <>
          <Text
            variant="bodyLarge"
            accessibilityLiveRegion="polite"
            style={styles.text}
          >
            {t("appUpdate.downloadFailed")}
          </Text>
          <Button mode="contained" onPress={onInstall}>
            {t("common.retry")}
          </Button>
          <Button onPress={() => void Linking.openURL(latestApkUrl)}>
            {t("appUpdate.downloadFromGithub")}
          </Button>
        </>
      );
  }
};

const styles = StyleSheet.create({
  content: {
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 24,
  },
  fullScreen: {
    flex: 1,
  },
  progress: {
    alignSelf: "stretch",
    gap: 8,
  },
  text: {
    textAlign: "center",
  },
});
