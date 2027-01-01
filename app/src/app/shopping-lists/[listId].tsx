import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { IconButton } from "react-native-paper";

import { ShoppingListScreen } from "@/features/shopping/shopping-list-screen";

const ShoppingListRoute = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const { listId } = useLocalSearchParams<{ listId: string }>();

  return (
    <>
      <Stack.Screen
        options={{
          title: t("shopping.title"),
          headerRight: () => (
            <IconButton
              icon="pencil-outline"
              accessibilityLabel={t("shopping.edit.title")}
              onPress={() => {
                router.push({
                  pathname: "/shopping-lists/[listId]/edit",
                  params: { listId },
                });
              }}
            />
          ),
        }}
      />
      <ShoppingListScreen listId={listId} />
    </>
  );
};

export default ShoppingListRoute;
