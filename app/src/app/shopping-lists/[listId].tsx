import { Stack, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";

import { ShoppingListScreen } from "@/features/shopping/shopping-list-screen";

const ShoppingListRoute = () => {
  const { t } = useTranslation();
  const { listId } = useLocalSearchParams<{ listId: string }>();

  return (
    <>
      <Stack.Screen options={{ title: t("shopping.title") }} />
      <ShoppingListScreen listId={listId} />
    </>
  );
};

export default ShoppingListRoute;
