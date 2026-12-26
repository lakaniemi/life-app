import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, StyleSheet, View } from "react-native";
import { Button, HelperText, Text, TextInput } from "react-native-paper";

import { parseInviteToken } from "@/features/families/invite-link";
import { Screen } from "@/ui/screen";

export const JoinWithInviteScreen = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const [text, setText] = useState("");
  const [hasNoLink, setHasNoLink] = useState(false);

  const changeText = (newText: string) => {
    setText(newText);
    setHasNoLink(false);
  };

  const openInvite = () => {
    const token = parseInviteToken(text);
    if (token === undefined) {
      setHasNoLink(true);
      return;
    }
    router.push({ pathname: "/join", params: { token } });
  };

  return (
    <Screen>
      <ScrollView
        // Otherwise the first tap on the button only closes the keyboard.
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.form}
      >
        <Text variant="bodyLarge">{t("joinWithInvite.description")}</Text>
        <View>
          <TextInput
            mode="outlined"
            label={t("joinWithInvite.link")}
            // Paper's label isn't read by screen readers.
            accessibilityLabel={t("joinWithInvite.link")}
            value={text}
            onChangeText={changeText}
            // A single-line field can drop the line breaks of a pasted message,
            // which would join the next word to the token.
            multiline
            autoCapitalize="none"
            autoCorrect={false}
            error={hasNoLink}
          />
          {hasNoLink && (
            <HelperText type="error" accessibilityLiveRegion="polite">
              {t("joinWithInvite.noLink")}
            </HelperText>
          )}
        </View>
        <Button
          mode="contained"
          onPress={openInvite}
          disabled={text.trim() === ""}
        >
          {t("joinWithInvite.continue")}
        </Button>
      </ScrollView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  form: {
    padding: 24,
    gap: 24,
  },
});
