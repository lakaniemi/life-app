import { Stack, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { IconButton } from "react-native-paper";

import { FamilyRow } from "@/features/families/family-row";
import { AccountPanel } from "@/features/session/account-panel";

const AccountRoute = () => {
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <>
      <Stack.Screen
        options={{
          title: "",
          headerBackVisible: false,
          headerShadowVisible: false,
          headerRight: () => (
            <IconButton
              icon="close"
              onPress={() => {
                router.back();
              }}
              accessibilityLabel={t("common.close")}
            />
          ),
        }}
      />
      <AccountPanel familyRow={<FamilyRow />} />
    </>
  );
};

export default AccountRoute;
