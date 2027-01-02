import { useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyboardAvoidingView, StyleSheet, View } from "react-native";
import { Button, Dialog, TextInput } from "react-native-paper";

import { DialogWindow } from "@/ui/dialog-window";

// The API's limit for names.
export const maxNameLength = 100;

type NameDialogProps = {
  title: string;
  label: string;
  initialName: string;
  // Called with the trimmed name, and only if it changed.
  onSave: (name: string) => void;
  saveLabel?: string;
  // For an optional name. Replaces Cancel with Skip.
  onSkip?: () => void;
  autoCapitalize?: "words" | "sentences";
  onClose: () => void;
};

// Render it only while it's open, so that each opening starts from the
// current name.
export const NameDialog = ({
  title,
  label,
  initialName,
  onSave,
  saveLabel,
  onSkip,
  autoCapitalize = "words",
  onClose,
}: NameDialogProps) => {
  const { t } = useTranslation();
  const [text, setText] = useState(initialName);
  const name = text.trim();

  const skip = () => {
    onSkip?.();
    onClose();
  };

  const save = () => {
    if (name !== initialName) {
      onSave(name);
    }
    onClose();
  };

  const submit = () => {
    if (name !== "") {
      save();
    } else if (onSkip) {
      skip();
    }
  };

  return (
    <DialogWindow onClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        {/* Paper positions the dialog absolutely, which ignores its parent's
            padding, so it needs a view that the padding does shrink. */}
        <View style={styles.fill}>
          <Dialog visible onDismiss={onClose}>
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Content>
              <TextInput
                mode="outlined"
                label={label}
                // Paper's label isn't read by screen readers.
                accessibilityLabel={label}
                value={text}
                onChangeText={setText}
                onSubmitEditing={submit}
                maxLength={maxNameLength}
                autoCapitalize={autoCapitalize}
                returnKeyType="done"
                autoFocus
              />
            </Dialog.Content>
            <Dialog.Actions>
              {onSkip ? (
                <Button onPress={skip}>{t("common.skip")}</Button>
              ) : (
                <Button onPress={onClose}>{t("common.cancel")}</Button>
              )}
              <Button onPress={save} disabled={name === ""}>
                {saveLabel ?? t("common.save")}
              </Button>
            </Dialog.Actions>
          </Dialog>
        </View>
      </KeyboardAvoidingView>
    </DialogWindow>
  );
};

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
});
