import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";
import { TouchableRipple } from "react-native-paper";

import { useCurrentUser } from "@/features/session/api";
import { UserAvatar } from "@/ui/user-avatar";

export const AccountButton = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const currentUser = useCurrentUser();

  return (
    <TouchableRipple
      borderless
      // Not push, which would open a second panel on a double tap.
      onPress={() => {
        router.navigate("/account");
      }}
      accessibilityRole="button"
      accessibilityLabel={t("account.open")}
      style={styles.button}
    >
      <UserAvatar name={currentUser.data?.user.name} size={32} />
    </TouchableRipple>
  );
};

const styles = StyleSheet.create({
  button: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
});
