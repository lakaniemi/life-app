import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";
import { Avatar, Menu, TouchableRipple } from "react-native-paper";

import { useCurrentUser } from "@/features/session/api";
import { useSession } from "@/features/session/session-provider";

const avatarSize = 32;

// The header's trailing avatar. It has no loading or error state of its own,
// so that Sign out stays reachable whatever /me is doing.
export const AccountMenu = () => {
  const { t } = useTranslation();
  const { signOut } = useSession();
  const currentUser = useCurrentUser();
  const [isOpen, setIsOpen] = useState(false);

  const initial = initialOf(currentUser.data?.user.name ?? "");

  const anchor = (
    <TouchableRipple
      borderless
      onPress={() => setIsOpen(true)}
      accessibilityRole="button"
      accessibilityLabel={t("accountMenu.open")}
      style={styles.anchor}
    >
      {initial === undefined ? (
        <Avatar.Icon icon="account" size={avatarSize} />
      ) : (
        <Avatar.Text label={initial} size={avatarSize} />
      )}
    </TouchableRipple>
  );

  return (
    <Menu
      visible={isOpen}
      onDismiss={() => setIsOpen(false)}
      anchor={anchor}
      anchorPosition="bottom"
      // Paper adds the status bar's height on Android, for layouts that don't
      // draw under it. The app is edge-to-edge, so the anchor's measured
      // position already includes it.
      statusBarHeight={0}
    >
      <Menu.Item
        leadingIcon="logout"
        title={t("accountMenu.signOut")}
        onPress={() => {
          setIsOpen(false);
          void signOut();
        }}
      />
    </Menu>
  );
};

// The first code point, not the first UTF-16 unit, so that a letter outside
// the Basic Multilingual Plane isn't cut in half.
const initialOf = (name: string) =>
  Array.from(name.trim())[0]?.toLocaleUpperCase();

const styles = StyleSheet.create({
  anchor: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
});
