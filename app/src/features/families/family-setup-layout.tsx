import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Button, Text, useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FamilyIllustration } from "@/features/families/family-illustration";
import { useCurrentUser } from "@/features/session/api";
import { useSession } from "@/features/session/session-provider";

type FamilySetupPageProps = {
  // Shown at the top, whatever state the page is in.
  banner?: ReactNode;
  children: ReactNode;
};

// Not the shared Screen, which expects a header above it.
export const FamilySetupPage = ({ banner, children }: FamilySetupPageProps) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { signOut } = useSession();
  const userName = useCurrentUser().data?.user.name;

  return (
    <View
      style={[
        styles.fill,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
        },
      ]}
    >
      {banner}
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        {children}
      </KeyboardAvoidingView>
      <View style={styles.account}>
        {userName !== undefined && (
          <Text
            variant="bodyMedium"
            style={[styles.userName, { color: colors.onSurfaceVariant }]}
          >
            {t("familySetup.signedInAs", { name: userName })}
          </Text>
        )}
        <Button onPress={() => void signOut()}>{t("account.signOut")}</Button>
      </View>
    </View>
  );
};

type FamilySetupStepProps = {
  title: string;
  description: string;
  children: ReactNode;
};

export const FamilySetupStep = ({
  title,
  description,
  children,
}: FamilySetupStepProps) => {
  const { colors } = useTheme();

  return (
    <ScrollView
      // Otherwise the first tap on a button only closes the keyboard.
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.step}
    >
      <FamilyIllustration />
      <View style={styles.intro}>
        <Text variant="headlineMedium" style={styles.centered}>
          {title}
        </Text>
        <Text
          variant="bodyLarge"
          style={[styles.centered, { color: colors.onSurfaceVariant }]}
        >
          {description}
        </Text>
      </View>
      <View style={styles.content}>{children}</View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  account: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 8,
  },
  userName: {
    flexShrink: 1,
  },
  step: {
    // Fills the screen to center the content, and scrolls when it doesn't fit.
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 24,
  },
  intro: {
    gap: 8,
  },
  centered: {
    textAlign: "center",
  },
  content: {
    alignSelf: "stretch",
  },
});
