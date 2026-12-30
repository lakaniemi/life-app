import * as Clipboard from "expo-clipboard";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Button, HelperText, TextInput } from "react-native-paper";

import {
  FamilySetupPage,
  FamilySetupStep,
} from "@/features/families/family-setup-layout";
import { parseInviteToken } from "@/features/families/invite-link";

export const JoinWithInviteScreen = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const [text, setText] = useState("");
  const token = parseInviteToken(text);
  const hasNoLink = text.trim() !== "" && token === undefined;

  // Only when asked to: reading the clipboard is the user's call, and Android
  // shows a message about it.
  const pasteFromClipboard = async () => {
    const copiedText = await Clipboard.getStringAsync().catch(() => "");
    if (copiedText !== "") {
      setText(copiedText);
    }
  };

  return (
    <FamilySetupPage>
      <FamilySetupStep
        title={t("joinWithInvite.title")}
        description={t("joinWithInvite.description")}
      >
        <TextInput
          mode="outlined"
          label={t("joinWithInvite.link")}
          // Paper's label isn't read by screen readers.
          accessibilityLabel={t("joinWithInvite.link")}
          value={text}
          onChangeText={setText}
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
                onPress={() => {
                  setText("");
                }}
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
        <View style={styles.actions}>
          <Button mode="outlined" onPress={() => void pasteFromClipboard()}>
            {t("joinWithInvite.paste")}
          </Button>
          <Button
            mode="contained"
            onPress={() => {
              router.push({ pathname: "/join", params: { token } });
            }}
            disabled={token === undefined}
          >
            {t("joinWithInvite.continue")}
          </Button>
        </View>
      </FamilySetupStep>
    </FamilySetupPage>
  );
};

const styles = StyleSheet.create({
  // Paper places a multiline field's text higher than its icon. This centers
  // the first line on the icon, and keeps a one-line field at Paper's 56dp.
  linkText: {
    lineHeight: 24,
    paddingTop: 11,
    paddingBottom: 13,
  },
  actions: {
    marginTop: 24,
    gap: 8,
  },
});
