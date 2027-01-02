import { randomUUID } from "expo-crypto";
import { useRouter } from "expo-router";

import { useCreateList } from "@/features/shopping/api";

// Opens the new list's edit screen without waiting for the list to be saved.
export const useStartNewList = (familyId: string) => {
  const router = useRouter();
  const createList = useCreateList(familyId);

  return (name?: string) => {
    const listId = randomUUID();
    createList.mutate({
      id: listId,
      name,
      createdAt: new Date().toISOString(),
    });
    router.push({
      pathname: "/shopping-lists/[listId]/edit",
      params: { listId },
    });
  };
};
