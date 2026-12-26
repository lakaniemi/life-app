import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";
import { Button, Dialog, Portal, Text, useTheme } from "react-native-paper";

type ConfirmDialogProps = {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  // For an action that waits for the server: the dialog stays open meanwhile,
  // and a failure shows in it.
  isPending?: boolean;
  error?: string;
};

// Render it only while it's open.
export const ConfirmDialog = ({
  title,
  message,
  confirmLabel,
  onConfirm,
  onClose,
  isPending = false,
  error,
}: ConfirmDialogProps) => {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <Portal>
      <Dialog visible dismissable={!isPending} onDismiss={onClose}>
        <Dialog.Title>{title}</Dialog.Title>
        <Dialog.Content style={styles.content}>
          <Text variant="bodyMedium">{message}</Text>
          {error !== undefined && (
            <Text
              variant="bodyMedium"
              accessibilityLiveRegion="polite"
              style={{ color: colors.error }}
            >
              {error}
            </Text>
          )}
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onClose} disabled={isPending}>
            {t("common.cancel")}
          </Button>
          <Button onPress={onConfirm} loading={isPending} disabled={isPending}>
            {confirmLabel}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
};

const styles = StyleSheet.create({
  content: {
    gap: 16,
  },
});
