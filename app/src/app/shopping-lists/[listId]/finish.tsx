import { useLocalSearchParams } from "expo-router";

import { FinishSheet } from "@/features/shopping/finish-sheet";

const FinishShoppingRoute = () => {
  const { listId, nextListId } = useLocalSearchParams<{
    listId: string;
    nextListId: string;
  }>();

  return <FinishSheet listId={listId} nextListId={nextListId} />;
};

export default FinishShoppingRoute;
