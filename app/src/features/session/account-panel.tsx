import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { Divider, List, Surface, Text, useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useCurrentUser } from "@/features/session/api";
import { useSession } from "@/features/session/session-provider";
import { UserAvatar } from "@/features/session/user-avatar";

const avatarSize = 48;

// Fills a transparent modal route: a backdrop over the screen below, and the
// card on top of it.
export const AccountPanel = () => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { signOut } = useSession();
  const name = useCurrentUser().data?.user.name;

  return (
    <View style={[styles.container, { paddingTop: insets.top + 8 }]}>
      <Pressable
        onPress={() => router.back()}
        accessibilityRole="button"
        accessibilityLabel={t("account.close")}
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]}
      />
      <Surface elevation={3} style={styles.card}>
        <View style={styles.user}>
          <UserAvatar name={name} size={avatarSize} />
          <Text variant="titleMedium" style={styles.name}>
            {name}
          </Text>
        </View>
        <Divider />
        {/* Signing out turns the route guard false, which removes the panel. */}
        <List.Item
          title={t("account.signOut")}
          left={({ color, style }) => (
            <List.Icon
              color={color}
              style={[style, styles.rowIcon]}
              icon="logout"
            />
          )}
          onPress={() => void signOut()}
          accessibilityRole="button"
        />
      </Surface>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 16,
  },
  card: {
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    borderRadius: 28,
    paddingVertical: 8,
  },
  user: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    padding: 16,
  },
  name: {
    flex: 1,
  },
  // As wide as the avatar, so that the rows' text lines up with the name.
  rowIcon: {
    width: avatarSize,
  },
});
