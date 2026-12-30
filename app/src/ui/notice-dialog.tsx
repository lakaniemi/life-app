import { useTranslation } from "react-i18next";
import { Button, Dialog, Portal, Text } from "react-native-paper";

type NoticeDialogProps = {
  title: string;
  message: string;
  onClose: () => void;
};

// For telling the user why something can't be done. Render it only while it's
// open.
export const NoticeDialog = ({
  title,
  message,
  onClose,
}: NoticeDialogProps) => {
  const { t } = useTranslation();

  return (
    <Portal>
      <Dialog visible onDismiss={onClose}>
        <Dialog.Title>{title}</Dialog.Title>
        <Dialog.Content>
          <Text variant="bodyMedium">{message}</Text>
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onClose}>{t("common.ok")}</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
};
