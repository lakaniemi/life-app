import { useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyboardAvoidingView, StyleSheet, View } from "react-native";
import { Button, Dialog, Portal, TextInput } from "react-native-paper";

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
export const NameDialog = (props: NameDialogProps) => (
  <Portal>
    <KeyboardAvoidingView behavior="padding" style={styles.fill}>
      {/* Paper positions the dialog absolutely, which ignores its parent's
          padding, so it needs a view that the padding does shrink. */}
      <View style={styles.fill}>
        <NameDialogContent {...props} />
      </View>
    </KeyboardAvoidingView>
  </Portal>
);

// A component of its own so that the text's state lives inside the Portal.
// Outside it, each key press would reach the input a render late, which makes
// the cursor jump.
const NameDialogContent = ({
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
  );
};

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
});
