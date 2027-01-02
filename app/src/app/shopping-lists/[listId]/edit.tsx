import { Stack, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";

import { EditListMenu } from "@/features/shopping/edit-list-menu";
import { EditListScreen } from "@/features/shopping/edit-list-screen";

const EditListRoute = () => {
  const { t } = useTranslation();
  const { listId } = useLocalSearchParams<{ listId: string }>();

  return (
    <>
      <Stack.Screen
        options={{
          title: t("shopping.edit.title"),
          headerRight: () => <EditListMenu listId={listId} />,
        }}
      />
      <EditListScreen listId={listId} />
    </>
  );
};

export default EditListRoute;
