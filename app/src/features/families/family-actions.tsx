import { useRouter } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { List, useTheme } from "react-native-paper";

import { errorMessage } from "@/api/error-message";
import { ApiError } from "@/api/errors";
import { useActiveFamily } from "@/features/families/active-family";
import {
  useDeleteFamily,
  useFamilyMembers,
  useLeaveFamily,
} from "@/features/families/api";
import { useCurrentUser } from "@/features/session/api";
import { i18n } from "@/i18n/i18n";
import { ConfirmDialog } from "@/ui/confirm-dialog";
import { NoticeDialog } from "@/ui/notice-dialog";

// Leave needs the members, to know whether anyone else is left to keep the
// family, so it waits for them. The others don't.
export const FamilyActions = () => {
  const { colors } = useTheme();
  const family = useActiveFamily();
  const members = useFamilyMembers(family.id).data?.members;
  const currentUserId = useCurrentUser().data?.user.id;
  const isAdmin = family.role === "admin";

  const others = members?.filter(({ id }) => id !== currentUserId);
  // Until you're known, your own row can't be told apart from the others.
  const canLeave =
    currentUserId !== undefined && others !== undefined && others.length > 0;

  if (!canLeave && !isAdmin) {
    return null;
  }

  return (
    <View style={[styles.rows, { backgroundColor: colors.elevation.level2 }]}>
      {isAdmin && <InviteRow />}
      {canLeave && (
        <LeaveRow
          currentUserId={currentUserId}
          isSoleAdmin={isAdmin && !others.some(({ role }) => role === "admin")}
        />
      )}
      {isAdmin && <DeleteRow />}
    </View>
  );
};

const InviteRow = () => {
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <List.Item
      title={t("invite.title")}
      left={(props) => <List.Icon {...props} icon="account-plus-outline" />}
      onPress={() => {
        router.push("/invite");
      }}
      accessibilityRole="button"
    />
  );
};

type LeaveRowProps = {
  currentUserId: string;
  isSoleAdmin: boolean;
};

const LeaveRow = ({ currentUserId, isSoleAdmin }: LeaveRowProps) => {
  const { t } = useTranslation();
  const family = useActiveFamily();
  const leave = useLeaveFamily(currentUserId);
  const [isOpen, setIsOpen] = useState(false);

  const close = () => {
    setIsOpen(false);
    leave.reset();
  };

  return (
    <>
      <List.Item
        title={t("family.leave")}
        left={(props) => <List.Icon {...props} icon="logout" />}
        onPress={() => {
          setIsOpen(true);
        }}
        accessibilityRole="button"
      />
      {isOpen && isSoleAdmin && (
        <NoticeDialog
          title={t("family.soleAdminDialog.title")}
          message={t("family.soleAdminDialog.message")}
          onClose={close}
        />
      )}
      {isOpen && !isSoleAdmin && (
        <ConfirmDialog
          title={t("family.leaveDialog.title", { name: family.name })}
          message={t("family.leaveDialog.message")}
          confirmLabel={t("family.leaveDialog.confirm")}
          onConfirm={() => {
            leave.mutate(family.id);
          }}
          onClose={close}
          isPending={leave.isPending}
          error={leave.error === null ? undefined : leaveError(leave.error)}
        />
      )}
    </>
  );
};

// Another admin's change can get there first: one demoted, or removed.
const leaveError = (error: Error): string => {
  if (
    error instanceof ApiError &&
    (error.code === "sole_admin" || error.code === "sole_member")
  ) {
    return i18n.t(`family.leaveErrors.${error.code}`);
  }
  return errorMessage(error);
};

const DeleteRow = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const family = useActiveFamily();
  const deleteFamily = useDeleteFamily();
  const [isOpen, setIsOpen] = useState(false);

  const close = () => {
    setIsOpen(false);
    deleteFamily.reset();
  };

  return (
    <>
      <List.Item
        title={t("family.delete")}
        titleStyle={{ color: colors.error }}
        left={(props) => (
          <List.Icon {...props} icon="delete-outline" color={colors.error} />
        )}
        onPress={() => {
          setIsOpen(true);
        }}
        accessibilityRole="button"
      />
      {isOpen && (
        <ConfirmDialog
          title={t("family.deleteDialog.title", { name: family.name })}
          message={t("family.deleteDialog.message")}
          confirmLabel={t("family.deleteDialog.confirm")}
          onConfirm={() => {
            deleteFamily.mutate(family.id);
          }}
          onClose={close}
          isPending={deleteFamily.isPending}
          error={
            deleteFamily.error === null
              ? undefined
              : errorMessage(deleteFamily.error)
          }
        />
      )}
    </>
  );
};

const styles = StyleSheet.create({
  rows: {
    margin: 16,
    borderRadius: 24,
    overflow: "hidden",
  },
});
