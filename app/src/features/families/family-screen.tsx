import { useRouter } from "expo-router";
import { Fragment, useState } from "react";
import { useTranslation } from "react-i18next";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import {
  Button,
  Divider,
  IconButton,
  List,
  Text,
  useTheme,
} from "react-native-paper";

import { errorMessage } from "@/api/error-message";
import { isWaitingForConnection } from "@/api/query-state";
import { useActiveFamily } from "@/features/families/active-family";
import { FamilyActions } from "@/features/families/family-actions";
import {
  useFamilyMembers,
  useRefreshFamily,
  useRenameFamily,
  type Member,
} from "@/features/families/api";
import { MemberMenu } from "@/features/families/member-menu";
import { useCurrentUser } from "@/features/session/api";
import { ErrorState } from "@/ui/error-state";
import { LoadingState } from "@/ui/loading-state";
import { NameDialog } from "@/ui/name-dialog";
import { Screen } from "@/ui/screen";
import { UserAvatar } from "@/ui/user-avatar";

// The name comes from the active family, so it shows whatever the members
// query is doing. Pulling down anywhere refreshes both.
export const FamilyScreen = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const { id: familyId, role } = useActiveFamily();
  const refreshFamily = useRefreshFamily(familyId);
  // Not the queries' isRefetching, which is also true for silent background
  // refetches.
  const [isRefreshing, setIsRefreshing] = useState(false);

  const refresh = async () => {
    setIsRefreshing(true);
    await refreshFamily();
    setIsRefreshing(false);
  };

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        testID="family"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void refresh()}
          />
        }
      >
        <FamilyName />
        <List.Subheader>{t("family.members")}</List.Subheader>
        <Members />
        {role === "admin" && (
          <Button
            mode="contained-tonal"
            icon="account-plus-outline"
            onPress={() => router.push("/invite")}
            style={styles.invite}
          >
            {t("invite.title")}
          </Button>
        )}
        <FamilyActions />
      </ScrollView>
    </Screen>
  );
};

const FamilyName = () => {
  const { t } = useTranslation();
  const family = useActiveFamily();
  const rename = useRenameFamily();
  const [isRenaming, setIsRenaming] = useState(false);

  return (
    <View style={styles.nameRow}>
      <Text variant="headlineSmall" style={styles.name}>
        {family.name}
      </Text>
      {family.role === "admin" && (
        <IconButton
          icon="pencil-outline"
          onPress={() => setIsRenaming(true)}
          accessibilityLabel={t("family.rename")}
        />
      )}
      {isRenaming && (
        <NameDialog
          title={t("family.rename")}
          label={t("family.name")}
          initialName={family.name}
          onSave={(name) => rename.mutate({ familyId: family.id, name })}
          onClose={() => setIsRenaming(false)}
        />
      )}
    </View>
  );
};

const Members = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { id: familyId, role } = useActiveFamily();
  const members = useFamilyMembers(familyId);
  const currentUserId = useCurrentUser().data?.user.id;

  if (isWaitingForConnection(members)) {
    return <ErrorState message={t("errors.offline")} />;
  }

  if (members.isPending) {
    return <LoadingState />;
  }

  if (members.isLoadingError) {
    return (
      <ErrorState
        message={errorMessage(members.error)}
        onRetry={() => void members.refetch()}
      />
    );
  }

  // Grouped like the account panel's rows. A family is short enough not to
  // need a virtualized list.
  return (
    <View
      style={[styles.members, { backgroundColor: colors.elevation.level2 }]}
    >
      {members.data.members.map((member, index) => (
        <Fragment key={member.id}>
          {index > 0 && <MemberDivider />}
          <MemberRow
            member={member}
            isCurrentUser={member.id === currentUserId}
            // Until the current user is known, your own row can't be told
            // apart, and removing yourself would be leaving.
            canManage={role === "admin" && currentUserId !== undefined}
          />
        </Fragment>
      ))}
    </View>
  );
};

type MemberRowProps = {
  member: Member;
  isCurrentUser: boolean;
  canManage: boolean;
};

// An admin manages everyone but themselves: the app doesn't offer giving up
// your own admin role.
const MemberRow = ({ member, isCurrentUser, canManage }: MemberRowProps) => {
  const { t } = useTranslation();
  const hasMenu = canManage && !isCurrentUser;

  return (
    <List.Item
      style={hasMenu ? styles.rowWithMenu : undefined}
      title={
        isCurrentUser ? t("family.you", { name: member.name }) : member.name
      }
      left={({ style }) => (
        <View style={style}>
          <UserAvatar name={member.name} size={40} />
        </View>
      )}
      description={
        member.role === "unknown"
          ? undefined
          : t(`family.roles.${member.role}`)
      }
      right={hasMenu ? () => <MemberMenu member={member} /> : undefined}
    />
  );
};

// Starts where the names do, after the avatar.
const MemberDivider = () => <Divider style={styles.divider} />;

const styles = StyleSheet.create({
  // Lets the loading and error states fill the space below the name.
  content: {
    flexGrow: 1,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingStart: 16,
    paddingEnd: 4,
    minHeight: 64,
  },
  name: {
    flex: 1,
  },
  members: {
    marginHorizontal: 16,
    borderRadius: 24,
    overflow: "hidden",
  },
  divider: {
    marginStart: 72,
  },
  invite: {
    marginTop: 16,
    marginHorizontal: 16,
  },
  // The menu button brings its own space around the icon.
  rowWithMenu: {
    paddingRight: 0,
  },
});
