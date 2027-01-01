import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { ShoppingListsScreen } from "@/features/shopping/shopping-lists-screen";

const ShoppingListsRoute = () => {
  const { t } = useTranslation();

  return (
    <>
      <Stack.Screen options={{ title: t("shopping.lists.title") }} />
      <ShoppingListsScreen />
    </>
  );
};

export default ShoppingListsRoute;
