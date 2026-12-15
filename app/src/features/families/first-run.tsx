import { randomUUID } from "expo-crypto";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, StyleSheet, View } from "react-native";
import {
  Button,
  HelperText,
  Text,
  TextInput,
  useTheme,
} from "react-native-paper";

import { errorMessage } from "@/api/error-message";
import { useCreateFamily } from "@/features/families/api";
import { useCurrentUser } from "@/features/session/api";
import { maxNameLength } from "@/ui/name-dialog";

export const FirstRun = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const userName = useCurrentUser().data?.user.name;
  const createFamily = useCreateFamily();
  // Kept across attempts, so that trying again never creates a second family.
  const [familyId] = useState(() => randomUUID());
  // Null until the user types, so that a name that loads late can still fill
  // in the suggestion, but never replaces what was typed.
  const [typedName, setTypedName] = useState<string | null>(null);

  const firstName = userName?.trim().split(/\s+/)[0];
  const suggestedName = firstName
    ? t("firstRun.suggestedName", { name: firstName })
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
      // At the top rather than centered, which keeps the form above the
      // keyboard.
      contentContainerStyle={styles.content}
    >
      <Text variant="headlineSmall">{t("firstRun.title")}</Text>
      <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
        {t("firstRun.description")}
      </Text>
      <View style={styles.field}>
        <TextInput
          mode="outlined"
          label={t("firstRun.familyName")}
          // Paper's label isn't read by screen readers.
          accessibilityLabel={t("firstRun.familyName")}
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
      <Button
        mode="contained"
        onPress={create}
        loading={createFamily.isPending}
        disabled={createFamily.isPending || name === ""}
      >
        {t("firstRun.create")}
      </Button>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: {
    padding: 24,
    gap: 16,
  },
  field: {
    marginTop: 8,
  },
});
