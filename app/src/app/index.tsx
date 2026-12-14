import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { HomeScreen } from "@/features/home/home-screen";
import { AccountMenu } from "@/features/session/account-menu";

const HomeRoute = () => {
  const { t } = useTranslation();

  return (
    <>
      <Stack.Screen
        options={{
          title: t("home.title"),
          headerRight: () => <AccountMenu />,
        }}
      />
      <HomeScreen />
    </>
  );
};

export default HomeRoute;
