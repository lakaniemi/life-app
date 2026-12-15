import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { apiFetch } from "@/api/client";
import { useApiMutation } from "@/api/use-api-mutation";
import { useApiQuery } from "@/api/use-api-query";
import { useSnackbar } from "@/ui/snackbar";

const userSchema = z.object({
  id: z.string(),
  name: z.string(),
});

const nonceSchema = z.object({ nonce: z.string() });

const googleLoginSchema = z.object({
  token: z.string(),
  user: userSchema,
});

const currentUserSchema = z.object({ user: userSchema });
type CurrentUser = z.infer<typeof currentUserSchema>;

// Plain functions rather than mutations: there's nothing cached to update, and
// a retried login would fail anyway, because the first attempt already
// consumed its nonce.

export const requestNonce = async () =>
  (await apiFetch("/auth/nonce", nonceSchema, { method: "POST" })).nonce;

export const loginWithGoogle = (idToken: string) =>
  apiFetch("/auth/google", googleLoginSchema, {
    method: "POST",
    body: { idToken },
  });

export const logout = () =>
  apiFetch("/auth/logout", z.void(), { method: "POST" });

export const currentUserKeys = {
  all: () => ["currentUser"] as const,
  rename: () => ["currentUser", "rename"] as const,
};

export const useCurrentUser = () =>
  useApiQuery({
    queryKey: currentUserKeys.all(),
    queryFn: ({ signal }) => apiFetch("/me", currentUserSchema, { signal }),
  });

export const useRenameCurrentUser = () => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const snackbar = useSnackbar();

  const setCachedName = (name: string) =>
    queryClient.setQueryData<CurrentUser>(
      currentUserKeys.all(),
      (current) => current && { ...current, user: { ...current.user, name } },
    );

  // Called while this rename still counts as pending itself. Any other one is
  // later, because the scope runs them in order.
  const hasLaterRename = () =>
    queryClient.isMutating({ mutationKey: currentUserKeys.rename() }) > 1;

  const rename = useApiMutation({
    mutationKey: currentUserKeys.rename(),
    scope: { id: "currentUser" },
    mutationFn: (name: string) =>
      apiFetch("/me", currentUserSchema, { method: "PATCH", body: { name } }),
    onMutate: async (name) => {
      // A refetch already under way could answer with the old name.
      await queryClient.cancelQueries({ queryKey: currentUserKeys.all() });
      const previousName = queryClient.getQueryData<CurrentUser>(
        currentUserKeys.all(),
      )?.user.name;
      setCachedName(name);
      return { previousName };
    },
    onError: (_error, name, result) => {
      // The user has already replaced this name, so there's nothing to undo
      // or retry.
      if (hasLaterRename()) {
        return;
      }
      if (result?.previousName !== undefined) {
        setCachedName(result.previousName);
      }
      snackbar.show(t("account.renameFailed"), {
        action: { label: t("common.retry"), onPress: () => rename.mutate(name) },
      });
    },
    onSettled: () => {
      if (!hasLaterRename()) {
        void queryClient.invalidateQueries({ queryKey: currentUserKeys.all() });
      }
    },
  });

  return rename;
};
