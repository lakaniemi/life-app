import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { HomeScreen } from "@/features/home/home-screen";
import { AccountButton } from "@/features/session/account-button";

const HomeRoute = () => {
  const { t } = useTranslation();

  return (
    <>
      <Stack.Screen
        options={{
          title: t("home.title"),
          headerRight: () => <AccountButton />,
        }}
      />
      <HomeScreen />
    </>
  );
};

export default HomeRoute;
