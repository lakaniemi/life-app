import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { IconButton, Menu } from "react-native-paper";

import { useActiveFamily } from "@/features/families/active-family";
import {
  useDeleteList,
  useOpenShoppingLists,
  useRenameList,
} from "@/features/shopping/api";
import { listTitle } from "@/features/shopping/list-title";
import { ConfirmDialog } from "@/ui/confirm-dialog";
import { NameDialog } from "@/ui/name-dialog";

export const EditListMenu = ({ listId }: { listId: string }) => {
  const { t } = useTranslation();
  const router = useRouter();
  const { id: familyId } = useActiveFamily();
  const list = useOpenShoppingLists(familyId).data?.shoppingLists.find(
    ({ id }) => id === listId,
  );
  const renameList = useRenameList(familyId);
  const deleteList = useDeleteList(familyId);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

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
        <Menu.Item
          title={t("shopping.edit.delete")}
          onPress={() => {
            setIsMenuOpen(false);
            setIsConfirmingDelete(true);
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
      {isConfirmingDelete && (
        <ConfirmDialog
          title={t("shopping.edit.deleteDialog.title", {
            list: listTitle(list),
          })}
          message={t("shopping.edit.deleteDialog.message")}
          confirmLabel={t("shopping.edit.deleteDialog.confirm")}
          onConfirm={() => {
            setIsConfirmingDelete(false);
            deleteList.mutate({ listId });
            // Not back, because the screen below can be the deleted list's own.
            router.dismissTo("/");
          }}
          onClose={() => {
            setIsConfirmingDelete(false);
          }}
        />
      )}
    </>
  );
};
