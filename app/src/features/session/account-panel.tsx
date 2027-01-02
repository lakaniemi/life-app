import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { IconButton, List, Text, useTheme } from "react-native-paper";

import { useCurrentUser, useRenameCurrentUser } from "@/features/session/api";
import { useSession } from "@/features/session/session-provider";
import { NameDialog } from "@/ui/name-dialog";
import { Screen } from "@/ui/screen";
import { UserAvatar } from "@/ui/user-avatar";

type AccountPanelProps = {
  // Given by the route, so that this feature doesn't import families.
  familyRow: ReactNode;
};

export const AccountPanel = ({ familyRow }: AccountPanelProps) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { signOut } = useSession();
  const name = useCurrentUser().data?.user.name;
  const rename = useRenameCurrentUser();
  const [isEditingName, setIsEditingName] = useState(false);

  return (
    <Screen hideOfflineBanner style={styles.content}>
      <View style={styles.user}>
        <UserAvatar name={name} size={80} />
        {name !== undefined && (
          <View style={styles.nameRow}>
            <Text variant="headlineSmall" style={styles.name}>
              {name}
            </Text>
            <IconButton
              icon="pencil-outline"
              onPress={() => {
                setIsEditingName(true);
              }}
              accessibilityLabel={t("account.editName")}
              style={styles.editButton}
            />
          </View>
        )}
      </View>
      <View style={[styles.rows, { backgroundColor: colors.elevation.level2 }]}>
        {familyRow}
        <List.Item
          title={t("about.title")}
          left={(props) => <List.Icon {...props} icon="information-outline" />}
          onPress={() => {
            router.push("/about");
          }}
          accessibilityRole="button"
        />
        <List.Item
          title={t("account.signOut")}
          left={(props) => <List.Icon {...props} icon="logout" />}
          onPress={() => void signOut()}
          accessibilityRole="button"
        />
      </View>
      {isEditingName && name !== undefined && (
        <NameDialog
          title={t("account.editName")}
          label={t("account.name")}
          initialName={name}
          onSave={rename.mutate}
          onClose={() => {
            setIsEditingName(false);
          }}
        />
      )}
    </Screen>
  );
};

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 16,
    gap: 24,
  },
  user: {
    alignItems: "center",
    gap: 12,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    // As wide as the button, so that the name stays centered.
    paddingStart: 48,
  },
  name: {
    flexShrink: 1,
    textAlign: "center",
  },
  editButton: {
    width: 48,
    height: 48,
    margin: 0,
  },
  rows: {
    borderRadius: 24,
    overflow: "hidden",
  },
});
