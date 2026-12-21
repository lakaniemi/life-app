import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { FamilyScreen } from "@/features/families/family-screen";

const FamilyRoute = () => {
  const { t } = useTranslation();

  return (
    <>
      <Stack.Screen options={{ title: t("family.title") }} />
      <FamilyScreen />
    </>
  );
};

export default FamilyRoute;
