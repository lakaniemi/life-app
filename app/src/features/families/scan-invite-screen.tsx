import {
  CameraView,
  PermissionStatus,
  useCameraPermissions,
} from "expo-camera";
import { useIsFocused, useRouter } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { AppState, Linking, StyleSheet, View } from "react-native";
import { Button, HelperText, useTheme } from "react-native-paper";

import {
  FamilySetupPage,
  FamilySetupStep,
} from "@/features/families/family-setup-layout";
import { parseInviteToken } from "@/features/families/invite-link";

export const ScanInviteScreen = () => (
  <FamilySetupPage>
    <ScanInvite />
  </FamilySetupPage>
);

const ScanInvite = () => {
  const { t } = useTranslation();
  const [permission, requestPermission, refreshPermission] =
    useCameraPermissions();
  const [hasCameraFailed, setHasCameraFailed] = useState(false);
  const isUndetermined = permission?.status === PermissionStatus.UNDETERMINED;
  const isGranted = permission?.granted === true;

  useEffect(() => {
    if (isUndetermined) {
      void requestPermission();
    }
  }, [isUndetermined, requestPermission]);

  // The user may return from the system settings with the camera allowed.
  useEffect(() => {
    if (isGranted) {
      return;
    }
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void refreshPermission();
      }
    });
    return () => {
      subscription.remove();
    };
  }, [isGranted, refreshPermission]);

  if (hasCameraFailed) {
    return (
      <ScanStep
        title={t("scanInvite.failed.title")}
        description={t("scanInvite.failed.description")}
      />
    );
  }

  if (isGranted) {
    return (
      <Scanner
        onFail={() => {
          setHasCameraFailed(true);
        }}
      />
    );
  }

  if (permission === null || isUndetermined) {
    return (
      <ScanStep
        title={t("scanInvite.title")}
        description={t("scanInvite.description")}
      />
    );
  }

  return (
    <ScanStep
      title={t("scanInvite.permission.title")}
      description={t("scanInvite.permission.description")}
    >
      {permission.canAskAgain ? (
        <Button mode="contained" onPress={() => void requestPermission()}>
          {t("scanInvite.permission.allow")}
        </Button>
      ) : (
        <Button mode="contained" onPress={() => void Linking.openSettings()}>
          {t("scanInvite.permission.openSettings")}
        </Button>
      )}
    </ScanStep>
  );
};

const Scanner = ({ onFail }: { onFail: () => void }) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const isFocused = useIsFocused();
  const [isOtherCode, setIsOtherCode] = useState(false);
  const hasOpenedInvite = useRef(false);

  // The camera keeps reporting a code for as long as it sees it.
  const handleScan = (text: string) => {
    if (hasOpenedInvite.current) {
      return;
    }
    const token = parseInviteToken(text);
    if (token === undefined) {
      setIsOtherCode(true);
      return;
    }
    hasOpenedInvite.current = true;
    router.replace({ pathname: "/join", params: { token } });
  };

  return (
    <ScanStep
      visual={
        <View
          style={[styles.camera, { backgroundColor: colors.surfaceVariant }]}
        >
          {/* The screens opened on top of this one leave it mounted, and the
              camera would stay on. */}
          {isFocused && (
            <CameraView
              style={styles.fill}
              accessibilityLabel={t("scanInvite.camera")}
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={({ data }) => {
                handleScan(data);
              }}
              onMountError={onFail}
            />
          )}
        </View>
      }
      title={t("scanInvite.title")}
      description={t("scanInvite.description")}
    >
      {isOtherCode && (
        <HelperText
          type="error"
          accessibilityLiveRegion="polite"
          style={styles.centered}
        >
          {t("scanInvite.notAnInvite")}
        </HelperText>
      )}
    </ScanStep>
  );
};

type ScanStepProps = {
  visual?: ReactNode;
  title: string;
  description: string;
  children?: ReactNode;
};

const ScanStep = ({ visual, title, description, children }: ScanStepProps) => {
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <FamilySetupStep visual={visual} title={title} description={description}>
      <View style={styles.actions}>
        {children}
        <Button
          onPress={() => {
            router.push("/join-with-invite");
          }}
        >
          {t("scanInvite.pasteInstead")}
        </Button>
      </View>
    </FamilySetupStep>
  );
};

const styles = StyleSheet.create({
  camera: {
    width: 280,
    height: 280,
    borderRadius: 24,
    // Clips the video to the rounded corners.
    overflow: "hidden",
  },
  fill: {
    flex: 1,
  },
  centered: {
    textAlign: "center",
  },
  actions: {
    gap: 8,
  },
});
