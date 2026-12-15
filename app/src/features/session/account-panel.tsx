import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { List, Text, useTheme } from "react-native-paper";

import { useCurrentUser } from "@/features/session/api";
import { useSession } from "@/features/session/session-provider";
import { UserAvatar } from "@/features/session/user-avatar";
import { Screen } from "@/ui/screen";

export const AccountPanel = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { signOut } = useSession();
  const name = useCurrentUser().data?.user.name;

  return (
    <Screen style={styles.content}>
      <View style={styles.user}>
        <UserAvatar name={name} size={80} />
        <Text variant="headlineSmall" style={styles.name}>
          {name}
        </Text>
      </View>
      <View
        style={[styles.rows, { backgroundColor: colors.elevation.level2 }]}
      >
        <List.Item
          title={t("account.signOut")}
          left={(props) => <List.Icon {...props} icon="logout" />}
          onPress={() => void signOut()}
          accessibilityRole="button"
        />
      </View>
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
  name: {
    textAlign: "center",
  },
  rows: {
    borderRadius: 24,
    overflow: "hidden",
  },
});
