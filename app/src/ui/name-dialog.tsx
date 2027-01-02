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
  onClose: () => void;
};

// Render it only while it's open, so that each opening starts from the
// current name.
export const NameDialog = ({
  title,
  label,
  initialName,
  onSave,
  onClose,
}: NameDialogProps) => {
  const { t } = useTranslation();
  const [text, setText] = useState(initialName);
  const name = text.trim();

  const save = () => {
    if (name === "") {
      return;
    }
    if (name !== initialName) {
      onSave(name);
    }
    onClose();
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
                onSubmitEditing={save}
                maxLength={maxNameLength}
                autoCapitalize="words"
                returnKeyType="done"
                autoFocus
              />
            </Dialog.Content>
            <Dialog.Actions>
              <Button onPress={onClose}>{t("common.cancel")}</Button>
              <Button onPress={save} disabled={name === ""}>
                {t("common.save")}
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
