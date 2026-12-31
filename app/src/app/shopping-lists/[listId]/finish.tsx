import { Redirect, useLocalSearchParams } from "expo-router";

import { FinishSheet } from "@/features/shopping/finish-sheet";

const FinishShoppingRoute = () => {
  const { listId, nextListId } = useLocalSearchParams<{
    listId: string;
    nextListId?: string;
  }>();

  // Opened by a link rather than from the list.
  if (nextListId === undefined) {
    return (
      <Redirect
        href={{ pathname: "/shopping-lists/[listId]", params: { listId } }}
      />
    );
  }

  return <FinishSheet listId={listId} nextListId={nextListId} />;
};

export default FinishShoppingRoute;
