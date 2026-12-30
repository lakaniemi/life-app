import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { List } from "react-native-paper";

import { useActiveFamily } from "@/features/families/active-family";

export const FamilyRow = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const family = useActiveFamily();

  return (
    <List.Item
      title={family.name}
      description={t("account.family")}
      left={(props) => <List.Icon {...props} icon="account-group-outline" />}
      onPress={() => {
        router.push("/family");
      }}
      accessibilityRole="button"
    />
  );
};
