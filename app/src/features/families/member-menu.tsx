import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";
import { IconButton, Menu } from "react-native-paper";

import { useActiveFamily } from "@/features/families/active-family";
import {
  useChangeMemberRole,
  useRemoveMember,
  type Member,
} from "@/features/families/api";
import { ConfirmDialog } from "@/ui/confirm-dialog";

// For admins, on everyone's row but their own.
export const MemberMenu = ({ member }: { member: Member }) => {
  const { t } = useTranslation();
  const { id: familyId } = useActiveFamily();
  const changeRole = useChangeMemberRole(familyId);
  const remove = useRemoveMember(familyId);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isConfirmingRemove, setIsConfirmingRemove] = useState(false);

  const choose = (action: () => void) => () => {
    setIsMenuOpen(false);
    action();
  };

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
            size={20}
            style={styles.menuButton}
            onPress={() => {
              setIsMenuOpen(true);
            }}
            accessibilityLabel={t("family.memberOptions", {
              name: member.name,
            })}
          />
        }
      >
        {member.role === "member" && (
          <Menu.Item
            title={t("family.makeAdmin")}
            onPress={choose(() => {
              changeRole.mutate({ memberId: member.id, role: "admin" });
            })}
          />
        )}
        {member.role === "admin" && (
          <Menu.Item
            title={t("family.removeAdmin")}
            onPress={choose(() => {
              changeRole.mutate({ memberId: member.id, role: "member" });
            })}
          />
        )}
        <Menu.Item
          title={t("family.removeMember")}
          onPress={choose(() => {
            setIsConfirmingRemove(true);
          })}
        />
      </Menu>
      {isConfirmingRemove && (
        <ConfirmDialog
          title={t("family.removeMemberDialog.title", { name: member.name })}
          message={t("family.removeMemberDialog.message")}
          confirmLabel={t("family.removeMemberDialog.confirm")}
          onConfirm={() => {
            remove.mutate({ memberId: member.id });
            setIsConfirmingRemove(false);
          }}
          onClose={() => {
            setIsConfirmingRemove(false);
          }}
        />
      )}
    </>
  );
};

const styles = StyleSheet.create({
  // A 48dp touch target whose icon ends 16dp from the card's edge, as the
  // avatar starts 16dp from the other one.
  menuButton: {
    width: 48,
    height: 48,
    margin: 0,
    marginEnd: 2,
  },
});
