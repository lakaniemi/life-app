import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";
import { TextInput } from "react-native-paper";

import { maxNameLength } from "@/ui/name-dialog";

type AddItemFieldProps = {
  text: string;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
};

export const AddItemField = ({
  text,
  onChangeText,
  onSubmit,
}: AddItemFieldProps) => {
  const { t } = useTranslation();

  return (
    <TextInput
      mode="outlined"
      placeholder={t("shopping.edit.addItem")}
      accessibilityLabel={t("shopping.edit.addItem")}
      value={text}
      onChangeText={onChangeText}
      onSubmitEditing={onSubmit}
      // Keeps the focus, so that the next item can be typed right away.
      submitBehavior="submit"
      returnKeyType="done"
      maxLength={maxNameLength}
      style={styles.field}
      right={
        text === "" ? undefined : (
          <TextInput.Icon
            icon="close"
            accessibilityLabel={t("common.clear")}
            onPress={() => {
              onChangeText("");
            }}
          />
        )
      }
    />
  );
};

const styles = StyleSheet.create({
  field: {
    marginHorizontal: 16,
    marginTop: 8,
  },
});
