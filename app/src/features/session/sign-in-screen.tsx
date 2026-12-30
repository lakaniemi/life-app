import { useEffect, useEffectEvent } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { ActivityIndicator, Text, useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GoogleSignInButton } from "@/features/session/google-sign-in-button";
import { useGoogleSignIn } from "@/features/session/use-google-sign-in";

// Google's guidance: offer the account sheet as soon as the screen opens, and
// keep the button for when it's dismissed or has nothing to offer.
export const SignInScreen = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const {
    isPending,
    isGoogleOpen,
    error,
    signInAutomatically,
    signInWithButton,
  } = useGoogleSignIn();

  const onMount = useEffectEvent(() => void signInAutomatically());
  useEffect(() => {
    onMount();
  }, []);

  // Not the shared Screen: there's no header to sit below, and the offline
  // banner's "showing cached data" doesn't apply when signed out.
  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
        },
      ]}
    >
      <Text variant="displaySmall">{t("signIn.title")}</Text>
      <View style={styles.button}>
        <GoogleSignInButton
          onPress={() => void signInWithButton()}
          disabled={isPending}
        />
        {isPending && !isGoogleOpen && (
          <ActivityIndicator
            accessibilityLabel={t("common.loading")}
            style={styles.progress}
          />
        )}
      </View>
      {error !== undefined && (
        <Text
          variant="bodyMedium"
          accessibilityLiveRegion="polite"
          style={[styles.error, { color: colors.error }]}
        >
          {error}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 32,
    paddingHorizontal: 24,
  },
  button: {
    justifyContent: "center",
  },
  progress: {
    position: "absolute",
    right: -40,
  },
  error: {
    textAlign: "center",
  },
});
