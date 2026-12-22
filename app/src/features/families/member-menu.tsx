import { useState } from "react";
import { useTranslation } from "react-i18next";
import { IconButton, Menu } from "react-native-paper";

import { errorMessage } from "@/api/error-message";
import { useActiveFamily } from "@/features/families/active-family";
import {
  useChangeMemberRole,
  useGiveUpAdminRole,
  useRemoveMember,
  type Member,
} from "@/features/families/api";
import { ConfirmDialog } from "@/ui/confirm-dialog";

type MemberMenuProps = {
  member: Member;
  isCurrentUser: boolean;
  hasOtherAdmin: boolean;
};

// For admins only. Your own row offers only giving up the role, while another
// admin remains, so the family always keeps one.
export const MemberMenu = ({
  member,
  isCurrentUser,
  hasOtherAdmin,
}: MemberMenuProps) => {
  if (isCurrentUser) {
    return member.role === "admin" && hasOtherAdmin ? (
      <OwnMemberMenu member={member} />
    ) : null;
  }
  return <OtherMemberMenu member={member} />;
};

const OtherMemberMenu = ({ member }: { member: Member }) => {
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
        onDismiss={() => setIsMenuOpen(false)}
        anchor={
          <MenuButton name={member.name} onPress={() => setIsMenuOpen(true)} />
        }
      >
        {member.role === "member" && (
          <Menu.Item
            title={t("family.makeAdmin")}
            onPress={choose(() =>
              changeRole.mutate({ memberId: member.id, role: "admin" }),
            )}
          />
        )}
        {member.role === "admin" && (
          <Menu.Item
            title={t("family.removeAdmin")}
            onPress={choose(() =>
              changeRole.mutate({ memberId: member.id, role: "member" }),
            )}
          />
        )}
        <Menu.Item
          title={t("family.removeMember")}
          onPress={choose(() => setIsConfirmingRemove(true))}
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
          onClose={() => setIsConfirmingRemove(false)}
        />
      )}
    </>
  );
};

const OwnMemberMenu = ({ member }: { member: Member }) => {
  const { t } = useTranslation();
  const { id: familyId } = useActiveFamily();
  const giveUp = useGiveUpAdminRole(familyId);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const close = () => {
    setIsConfirming(false);
    giveUp.reset();
  };

  // On success this row unmounts, as the admin controls go, so there's
  // nothing to close then.
  return (
    <>
      <Menu
        visible={isMenuOpen}
        onDismiss={() => setIsMenuOpen(false)}
        anchor={
          <MenuButton name={member.name} onPress={() => setIsMenuOpen(true)} />
        }
      >
        <Menu.Item
          title={t("family.removeAdmin")}
          onPress={() => {
            setIsMenuOpen(false);
            setIsConfirming(true);
          }}
        />
      </Menu>
      {isConfirming && (
        <ConfirmDialog
          title={t("family.giveUpAdminDialog.title")}
          message={t("family.giveUpAdminDialog.message")}
          confirmLabel={t("family.giveUpAdminDialog.confirm")}
          onConfirm={() => giveUp.mutate(member.id)}
          onClose={close}
          isPending={giveUp.isPending}
          error={giveUp.isError ? errorMessage(giveUp.error) : undefined}
        />
      )}
    </>
  );
};

type MenuButtonProps = { name: string; onPress: () => void };

const MenuButton = ({ name, onPress }: MenuButtonProps) => {
  const { t } = useTranslation();

  return (
    <IconButton
      icon="dots-vertical"
      onPress={onPress}
      accessibilityLabel={t("family.memberOptions", { name })}
    />
  );
};
