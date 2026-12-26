import { randomUUID } from "expo-crypto";
import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import {
  Button,
  HelperText,
  Text,
  TextInput,
  useTheme,
} from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { errorMessage } from "@/api/error-message";
import { isWaitingForConnection } from "@/api/query-state";
import { useCreateFamily, useFamilies } from "@/features/families/api";
import { FamilyIllustration } from "@/features/families/family-illustration";
import { useCurrentUser } from "@/features/session/api";
import { useSession } from "@/features/session/session-provider";
import { ErrorState } from "@/ui/error-state";
import { LoadingState } from "@/ui/loading-state";
import { maxNameLength } from "@/ui/name-dialog";

type FamilySetupScreenProps = {
  // Shown at the top, whatever state the screen is in.
  banner?: ReactNode;
};

// Where a signed-in user is while the app knows of no family of theirs: there
// is none, or the list hasn't loaded yet. The route guard opens Home as soon
// as there is one.
export const FamilySetupScreen = ({ banner }: FamilySetupScreenProps) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { signOut } = useSession();
  const userName = useCurrentUser().data?.user.name;

  // Not the shared Screen, which expects a header above it.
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
        <FamilySetup userName={userName} />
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

const FamilySetup = ({ userName }: { userName: string | undefined }) => {
  const { t } = useTranslation();
  const families = useFamilies();

  if (isWaitingForConnection(families)) {
    return <ErrorState message={t("errors.offline")} />;
  }

  if (families.isPending) {
    return <LoadingState />;
  }

  if (families.isLoadingError) {
    return (
      <ErrorState
        message={errorMessage(families.error)}
        onRetry={() => void families.refetch()}
      />
    );
  }

  return <CreateFamilyForm userName={userName} />;
};

const CreateFamilyForm = ({ userName }: { userName: string | undefined }) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const createFamily = useCreateFamily();
  // Kept across attempts, so that trying again never creates a second family.
  const [familyId] = useState(() => randomUUID());
  // Null until the user types, so that a name that loads late can still fill
  // in the suggestion, but never replaces what was typed.
  const [typedName, setTypedName] = useState<string | null>(null);

  const firstName = userName?.trim().split(/\s+/)[0];
  const suggestedName = firstName
    ? t("familySetup.suggestedName", { name: firstName })
    : "";
  const text = typedName ?? suggestedName;
  const name = text.trim();

  const create = () => {
    if (name !== "") {
      createFamily.mutate({ id: familyId, name });
    }
  };

  return (
    <ScrollView
      // Otherwise the first tap on the button only closes the keyboard.
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.form}
    >
      <FamilyIllustration />
      <View style={styles.intro}>
        <Text variant="headlineMedium" style={styles.centered}>
          {t("familySetup.title")}
        </Text>
        <Text
          variant="bodyLarge"
          style={[styles.centered, { color: colors.onSurfaceVariant }]}
        >
          {t("familySetup.description")}
        </Text>
      </View>
      <View style={styles.fullWidth}>
        <TextInput
          mode="outlined"
          label={t("familySetup.familyName")}
          // Paper's label isn't read by screen readers.
          accessibilityLabel={t("familySetup.familyName")}
          value={text}
          onChangeText={setTypedName}
          onSubmitEditing={create}
          maxLength={maxNameLength}
          autoCapitalize="words"
          returnKeyType="done"
          disabled={createFamily.isPending}
          error={createFamily.isError}
        />
        {createFamily.isError && (
          <HelperText type="error" accessibilityLiveRegion="polite">
            {errorMessage(createFamily.error)}
          </HelperText>
        )}
      </View>
      <View style={[styles.fullWidth, styles.actions]}>
        <Button
          mode="contained"
          onPress={create}
          loading={createFamily.isPending}
          disabled={createFamily.isPending || name === ""}
        >
          {t("familySetup.create")}
        </Button>
        <Button
          onPress={() => router.push("/join-with-invite")}
          disabled={createFamily.isPending}
        >
          {t("familySetup.joinWithInvite")}
        </Button>
      </View>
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
  form: {
    // Fills the screen to center the form, and scrolls when it doesn't fit.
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
  fullWidth: {
    alignSelf: "stretch",
  },
  actions: {
    gap: 8,
  },
});
