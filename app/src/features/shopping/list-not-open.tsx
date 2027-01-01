import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { EmptyState } from "@/ui/empty-state";

export const ListNotOpen = () => {
  const { t } = useTranslation();
  const router = useRouter();

  return (
    <EmptyState
      icon="cart-off"
      title={t("shopping.notOpen.title")}
      description={t("shopping.notOpen.description")}
      action={{
        label: t("shopping.notOpen.goHome"),
        onPress: () => {
          router.dismissTo("/");
        },
      }}
    />
  );
};
