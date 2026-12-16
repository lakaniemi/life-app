import {
  useMutation,
  useQuery, // eslint-disable-line no-restricted-imports -- for the root layout, which has no focus to follow
  useQueryClient,
} from "@tanstack/react-query";
import { z } from "zod";

import { apiFetch } from "@/api/client";

const familySchema = z.object({
  id: z.string(),
  name: z.string(),
  // The current user's own role in the family.
  role: z.enum(["admin", "member", "unknown"]).catch("unknown"),
});

export type Family = z.infer<typeof familySchema>;

export const familiesSchema = z.object({ families: z.array(familySchema) });
type Families = z.infer<typeof familiesSchema>;

const createdFamilySchema = z.object({ family: familySchema });

// The list isn't just ["families"]: keys match by prefix, so refetching it
// would also refetch everything inside every family.
export const familyKeys = {
  list: () => ["families", "list"] as const,
};

export const useFamilies = ({ enabled = true } = {}) =>
  useQuery({
    enabled,
    queryKey: familyKeys.list(),
    queryFn: ({ signal }) => apiFetch("/families", familiesSchema, { signal }),
    // The user may have got a family since, on another phone. A restored empty
    // list would offer them to create a second one.
    meta: { persist: (data) => (data as Families).families.length > 0 },
  });

// Not optimistic: it decides which screens the user can reach. Repeating it
// with the same id creates the family only once.
export const useCreateFamily = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (newFamily: { id: string; name: string }) =>
      apiFetch("/families", createdFamilySchema, {
        method: "POST",
        body: newFamily,
      }),
    onSuccess: async ({ family }) => {
      // A refetch already under way could answer without the family.
      await queryClient.cancelQueries({ queryKey: familyKeys.list() });
      // Without a cached list, the user has signed out in the meantime.
      queryClient.setQueryData<Families>(
        familyKeys.list(),
        (current) =>
          current && {
            families: [
              ...current.families.filter(({ id }) => id !== family.id),
              family,
            ],
          },
      );
    },
  });
};
