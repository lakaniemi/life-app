import * as Clipboard from "expo-clipboard";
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

  // Only when asked to: reading the clipboard is the user's call, and Android
  // shows a message about it.
  const pasteFromClipboard = async () => {
    const copiedText = await Clipboard.getStringAsync().catch(() => "");
    setText(copiedText);
    setHasNoLink(parseInviteToken(copiedText) === undefined);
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
            contentStyle={styles.linkText}
            autoCapitalize="none"
            autoCorrect={false}
            error={hasNoLink}
            right={
              text === "" ? undefined : (
                <TextInput.Icon
                  icon="close"
                  onPress={() => changeText("")}
                  accessibilityLabel={t("common.clear")}
                />
              )
            }
          />
          {hasNoLink && (
            <HelperText type="error" accessibilityLiveRegion="polite">
              {t("joinWithInvite.noLink")}
            </HelperText>
          )}
        </View>
        <View style={styles.actions}>
          <Button mode="outlined" onPress={() => void pasteFromClipboard()}>
            {t("joinWithInvite.paste")}
          </Button>
          <Button
            mode="contained"
            onPress={openInvite}
            disabled={text.trim() === ""}
          >
            {t("joinWithInvite.continue")}
          </Button>
        </View>
      </ScrollView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  form: {
    padding: 24,
    gap: 24,
  },
  // Paper places a multiline field's text higher than its icon. This centers
  // the first line on the icon, and keeps a one-line field at Paper's 56dp.
  linkText: {
    lineHeight: 24,
    paddingTop: 11,
    paddingBottom: 13,
  },
  actions: {
    gap: 8,
  },
});
