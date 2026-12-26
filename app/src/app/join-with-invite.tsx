import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { JoinWithInviteScreen } from "@/features/families/join-with-invite-screen";

const JoinWithInviteRoute = () => {
  const { t } = useTranslation();

  return (
    <>
      <Stack.Screen options={{ title: t("joinWithInvite.title") }} />
      <JoinWithInviteScreen />
    </>
  );
};

export default JoinWithInviteRoute;
