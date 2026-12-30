import { Stack, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";

import { useActiveFamily } from "@/features/families/active-family";
import { useOpenShoppingLists } from "@/features/shopping/api";
import { listTitle } from "@/features/shopping/list-title";
import { ShoppingListScreen } from "@/features/shopping/shopping-list-screen";

const ShoppingListRoute = () => {
  const { t } = useTranslation();
  const { listId } = useLocalSearchParams<{ listId: string }>();
  const { id: familyId } = useActiveFamily();
  const list = useOpenShoppingLists(familyId).data?.shoppingLists.find(
    ({ id }) => id === listId,
  );

  return (
    <>
      <Stack.Screen
        options={{ title: list ? listTitle(list) : t("shopping.title") }}
      />
      <ShoppingListScreen listId={listId} />
    </>
  );
};

export default ShoppingListRoute;
