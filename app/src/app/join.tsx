import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { IconButton } from "react-native-paper";

import { JoinScreen } from "@/features/families/join-screen";

const JoinRoute = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const { token } = useLocalSearchParams<{ token?: string }>();

  // With nothing below, a link started the app. The guards then choose between
  // Home and family setup.
  const close = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  };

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
              onPress={close}
              accessibilityLabel={t("common.close")}
            />
          ),
        }}
      />
      <JoinScreen token={token} />
    </>
  );
};

export default JoinRoute;
