import { randomUUID } from "expo-crypto";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";
import { Button, HelperText, TextInput } from "react-native-paper";

import { errorMessage } from "@/api/error-message";
import { useCreateFamily } from "@/features/families/api";
import {
  FamilySetupPage,
  FamilySetupStep,
} from "@/features/families/family-setup-layout";
import { useCurrentUser } from "@/features/session/api";
import { maxNameLength } from "@/ui/name-dialog";

// The route guard closes it and opens Home once the family is created.
export const CreateFamilyScreen = () => {
  const { t } = useTranslation();
  const userName = useCurrentUser().data?.user.name;
  const createFamily = useCreateFamily();
  // Kept across attempts, so that trying again never creates a second family.
  const [familyId] = useState(() => randomUUID());
  // Undefined until the user types, so that a name that loads late can still
  // fill in the suggestion, but never replaces what was typed.
  const [typedName, setTypedName] = useState<string>();

  const firstName = userName?.trim().split(/\s+/)[0];
  const suggestedName = firstName
    ? t("createFamily.suggestedName", { name: firstName })
    : "";
  const text = typedName ?? suggestedName;
  const name = text.trim();

  const create = () => {
    if (name !== "") {
      createFamily.mutate({ id: familyId, name });
    }
  };

  return (
    <FamilySetupPage>
      <FamilySetupStep
        title={t("createFamily.title")}
        description={t("createFamily.description")}
      >
        <TextInput
          mode="outlined"
          label={t("createFamily.familyName")}
          // Paper's label isn't read by screen readers.
          accessibilityLabel={t("createFamily.familyName")}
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
        <Button
          mode="contained"
          onPress={create}
          loading={createFamily.isPending}
          disabled={createFamily.isPending || name === ""}
          style={styles.create}
        >
          {t("createFamily.create")}
        </Button>
      </FamilySetupStep>
    </FamilySetupPage>
  );
};

const styles = StyleSheet.create({
  create: {
    marginTop: 24,
  },
});
