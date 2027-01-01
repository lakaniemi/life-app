import { Stack, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";

import { EditListScreen } from "@/features/shopping/edit-list-screen";

const EditListRoute = () => {
  const { t } = useTranslation();
  const { listId } = useLocalSearchParams<{ listId: string }>();

  return (
    <>
      <Stack.Screen options={{ title: t("shopping.edit.title") }} />
      <EditListScreen listId={listId} />
    </>
  );
};

export default EditListRoute;
