import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { AboutScreen } from "@/features/about/about-screen";

const AboutRoute = () => {
  const { t } = useTranslation();

  return (
    <>
      <Stack.Screen options={{ title: t("about.title") }} />
      <AboutScreen />
    </>
  );
};

export default AboutRoute;
