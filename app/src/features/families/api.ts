import {
  useMutation,
  useQuery, // eslint-disable-line no-restricted-imports -- for the root layout, which has no focus to follow
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { apiFetch } from "@/api/client";
import { isNotFoundError } from "@/api/errors";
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
export type Families = z.infer<typeof familiesSchema>;

const familyEnvelopeSchema = z.object({ family: familySchema });

const memberSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: roleSchema,
  joinedAt: z.string(),
});

export type Member = z.infer<typeof memberSchema>;

export const membersSchema = z.object({ members: z.array(memberSchema) });
type Members = z.infer<typeof membersSchema>;

const memberEnvelopeSchema = z.object({ member: memberSchema });

// The list isn't just ["families"]: keys match by prefix, so refetching it
// would also refetch everything inside every family.
export const familyKeys = {
  list: () => ["families", "list"] as const,
  members: (familyId: string) => ["families", familyId, "members"] as const,
  newInvite: (familyId: string) =>
    ["families", familyId, "new-invite"] as const,
};

type UseFamiliesOptions = {
  enabled?: boolean;
  alwaysRefetchOnMount?: boolean;
};

export const useFamilies = ({
  enabled = true,
  alwaysRefetchOnMount = false,
}: UseFamiliesOptions = {}) =>
  useQuery({
    enabled,
    refetchOnMount: alwaysRefetchOnMount ? "always" : true,
    queryKey: familyKeys.list(),
    queryFn: ({ signal }) => apiFetch("/families", familiesSchema, { signal }),
    // The user may have got a family since, on another phone. A restored empty
    // list would offer them to create a second one.
    meta: { persist: (data) => (data as Families).families.length > 0 },
  });

const addToFamiliesList = async (queryClient: QueryClient, family: Family) => {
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
};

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
    onSuccess: ({ family }) => addToFamiliesList(queryClient, family),
  });
};

const newInviteSchema = z.object({ invite: z.object({ token: z.string() }) });

// A query although it creates something: the screen loads it like any data, and
// an extra invite from a retry is harmless. It stays the same while it's shown,
// and each opening of the screen makes a new one.
export const useNewInvite = (familyId: string) => {
  const queryClient = useQueryClient();

  return useApiQuery({
    queryKey: familyKeys.newInvite(familyId),
    queryFn: async ({ signal }) => {
      const response = await apiFetch(
        `/families/${familyId}/invites`,
        newInviteSchema,
        { method: "POST", signal },
      );
      // Someone may join while the invite is shown, so the family screen
      // refetches its members when the user goes back to it.
      await queryClient.invalidateQueries({
        queryKey: familyKeys.members(familyId),
        refetchType: "none",
      });
      return response;
    },
    staleTime: Infinity,
    gcTime: 0,
    // The token lets anyone who has it join.
    meta: { persist: false },
  });
};

const invitedFamilySchema = z.object({ id: z.string(), name: z.string() });

export type InvitedFamily = z.infer<typeof invitedFamilySchema>;

// The API also says whether the user is already a member, but the families list
// is the app's source for that. A cached preview would be wrong after joining
// or leaving.
const invitePreviewSchema = z.object({ family: invitedFamilySchema });

export const inviteKeys = {
  preview: (token: string) => ["invites", token] as const,
};

// The token comes from a link, so it can hold anything.
const invitePath = (token: string) => `/invites/${encodeURIComponent(token)}`;

export const useInvitePreview = (token: string) =>
  useApiQuery({
    queryKey: inviteKeys.preview(token),
    queryFn: ({ signal }) =>
      apiFetch(invitePath(token), invitePreviewSchema, { signal }),
    // The key holds the token, which lets anyone who has it join.
    meta: { persist: false },
  });

// Not optimistic, like creating: it decides which screens the user can reach.
// Accepting again changes nothing, so a retry is safe.
export const useAcceptInvite = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (invite: { token: string; family: InvitedFamily }) =>
      apiFetch(`${invitePath(invite.token)}/accept`, z.void(), {
        method: "POST",
      }),
    onSuccess: (_, { family }) =>
      addToFamiliesList(queryClient, { ...family, role: "member" }),
  });
};

// For a repeated delete: a 404 means an earlier attempt succeeded and only its
// answer was lost.
const deleteIgnoringNotFound = async (path: string) => {
  try {
    await apiFetch(path, z.void(), { method: "DELETE" });
  } catch (error) {
    if (!isNotFoundError(error)) {
      throw error;
    }
  }
};

// Not optimistic, like creating: it decides which screens the user can reach.
// Taking the family out of the list lets the route guard open family setup.
const useLeaveOrDeleteFamily = (path: (familyId: string) => string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (familyId: string) => deleteIgnoringNotFound(path(familyId)),
    onSuccess: async (_, familyId) => {
      await queryClient.cancelQueries({ queryKey: familyKeys.list() });
      queryClient.setQueryData<Families>(
        familyKeys.list(),
        (current) =>
          current && {
            families: current.families.filter(({ id }) => id !== familyId),
          },
      );
    },
  });
};

export const useLeaveFamily = (currentUserId: string) =>
  useLeaveOrDeleteFamily(
    (familyId) => `/families/${familyId}/members/${currentUserId}`,
  );

export const useDeleteFamily = () =>
  useLeaveOrDeleteFamily((familyId) => `/families/${familyId}`);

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

type RoleChange = { memberId: string; role: "admin" | "member" };

// Someone else's role. The app doesn't offer changing your own, which is in the
// families list too.
export const useChangeMemberRole = (familyId: string) => {
  const { t } = useTranslation();

  return useOptimisticMutation({
    queryKey: familyKeys.members(familyId),
    mutationFn: ({ memberId, role }: RoleChange) =>
      apiFetch(
        `/families/${familyId}/members/${memberId}`,
        memberEnvelopeSchema,
        { method: "PATCH", body: { role } },
      ),
    applyChange: (current: Members, { memberId, role }) => ({
      members: current.members.map((member) =>
        member.id === memberId ? { ...member, role } : member,
      ),
    }),
    failureMessage: t("family.roleChangeFailed"),
  });
};

export const useRemoveMember = (familyId: string) => {
  const { t } = useTranslation();

  return useOptimisticMutation({
    queryKey: familyKeys.members(familyId),
    mutationFn: ({ memberId }: { memberId: string }) =>
      deleteIgnoringNotFound(`/families/${familyId}/members/${memberId}`),
    applyChange: (current: Members, { memberId }) => ({
      members: current.members.filter((member) => member.id !== memberId),
    }),
    failureMessage: t("family.removeFailed"),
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
