import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { InviteScreen } from "@/features/families/invite-screen";

const InviteRoute = () => {
  const { t } = useTranslation();

  return (
    <>
      <Stack.Screen options={{ title: t("invite.title") }} />
      <InviteScreen />
    </>
  );
};

export default InviteRoute;
