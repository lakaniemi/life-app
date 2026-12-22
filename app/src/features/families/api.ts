import {
  useMutation,
  useQuery, // eslint-disable-line no-restricted-imports -- for the root layout, which has no focus to follow
  useQueryClient,
} from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { apiFetch } from "@/api/client";
import { useApiQuery } from "@/api/use-api-query";
import { useOptimisticMutation } from "@/api/use-optimistic-mutation";

const roleSchema = z.enum(["admin", "member", "unknown"]).catch("unknown");

const familySchema = z.object({
  id: z.string(),
  name: z.string(),
  // The current user's own role in the family.
  role: roleSchema,
});

export type Family = z.infer<typeof familySchema>;

export const familiesSchema = z.object({ families: z.array(familySchema) });
type Families = z.infer<typeof familiesSchema>;

const familyEnvelopeSchema = z.object({ family: familySchema });

const memberSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: roleSchema,
  joinedAt: z.string(),
});

export type Member = z.infer<typeof memberSchema>;

export const membersSchema = z.object({ members: z.array(memberSchema) });

// The list isn't just ["families"]: keys match by prefix, so refetching it
// would also refetch everything inside every family.
export const familyKeys = {
  list: () => ["families", "list"] as const,
  members: (familyId: string) => ["families", familyId, "members"] as const,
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
      apiFetch("/families", familyEnvelopeSchema, {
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

export const useFamilyMembers = (familyId: string) =>
  useApiQuery({
    queryKey: familyKeys.members(familyId),
    queryFn: ({ signal }) =>
      apiFetch(`/families/${familyId}/members`, membersSchema, { signal }),
  });

// The name shows from the families list, which is the only query holding it.
export const useRenameFamily = () => {
  const { t } = useTranslation();

  return useOptimisticMutation({
    queryKey: familyKeys.list(),
    mutationFn: ({ familyId, name }: { familyId: string; name: string }) =>
      apiFetch(`/families/${familyId}`, familyEnvelopeSchema, {
        method: "PATCH",
        body: { name },
      }),
    applyChange: (current: Families, { familyId, name }) => ({
      families: current.families.map((family) =>
        family.id === familyId ? { ...family, name } : family,
      ),
    }),
    failureMessage: t("family.renameFailed"),
  });
};

// For pull-to-refresh: everything the family screen shows.
export const useRefreshFamily = (familyId: string) => {
  const queryClient = useQueryClient();

  return () =>
    Promise.all([
      queryClient.refetchQueries({ queryKey: familyKeys.list() }),
      queryClient.refetchQueries({ queryKey: familyKeys.members(familyId) }),
    ]);
};
