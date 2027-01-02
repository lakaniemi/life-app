import { useState } from "react";
import { useTranslation } from "react-i18next";
import { IconButton, Menu } from "react-native-paper";

import { useActiveFamily } from "@/features/families/active-family";
import { useOpenShoppingLists, useRenameList } from "@/features/shopping/api";
import { NameDialog } from "@/ui/name-dialog";

export const EditListMenu = ({ listId }: { listId: string }) => {
  const { t } = useTranslation();
  const { id: familyId } = useActiveFamily();
  const list = useOpenShoppingLists(familyId).data?.shoppingLists.find(
    ({ id }) => id === listId,
  );
  const renameList = useRenameList(familyId);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);

  if (list === undefined) {
    return null;
  }

  return (
    <>
      <Menu
        visible={isMenuOpen}
        onDismiss={() => {
          setIsMenuOpen(false);
        }}
        anchor={
          <IconButton
            icon="dots-vertical"
            accessibilityLabel={t("shopping.edit.options")}
            onPress={() => {
              setIsMenuOpen(true);
            }}
          />
        }
      >
        <Menu.Item
          title={t("shopping.edit.rename")}
          onPress={() => {
            setIsMenuOpen(false);
            setIsRenaming(true);
          }}
        />
      </Menu>
      {isRenaming && (
        <NameDialog
          title={t("shopping.edit.rename")}
          label={t("shopping.lists.name")}
          initialName={list.name ?? ""}
          autoCapitalize="sentences"
          onSave={(name) => {
            renameList.mutate({ listId, name });
          }}
          onClose={() => {
            setIsRenaming(false);
          }}
        />
      )}
    </>
  );
};
