import { useTranslation } from "react-i18next";
import { ScrollView, StyleSheet } from "react-native";
import { Button, Dialog, Text, useTheme } from "react-native-paper";

import type { Category } from "@/features/shopping/categories";
import { CategoryButtons } from "@/features/shopping/category-buttons";
import { DialogWindow } from "@/ui/dialog-window";

type ChangeCategoryDialogProps = {
  itemName: string;
  category: Category;
  onSelect: (category: Category) => void;
  onClose: () => void;
};

// Render it only while it's open.
export const ChangeCategoryDialog = ({
  itemName,
  category,
  onSelect,
  onClose,
}: ChangeCategoryDialogProps) => {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <DialogWindow onClose={onClose}>
      <Dialog visible onDismiss={onClose}>
        <Dialog.Title>{itemName}</Dialog.Title>
        <Dialog.ScrollArea style={styles.scrollArea}>
          <ScrollView contentContainerStyle={styles.content}>
            <Text
              variant="labelLarge"
              style={{ color: colors.onSurfaceVariant }}
            >
              {t("shopping.edit.category")}
            </Text>
            <CategoryButtons selected={category} onSelect={onSelect} />
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onClose}>{t("common.cancel")}</Button>
        </Dialog.Actions>
      </Dialog>
    </DialogWindow>
  );
};

const styles = StyleSheet.create({
  scrollArea: {
    paddingHorizontal: 16,
  },
  content: {
    gap: 8,
    paddingVertical: 16,
  },
});
