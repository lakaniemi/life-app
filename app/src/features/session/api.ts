import { useTranslation } from "react-i18next";
import { z } from "zod";

import { apiFetch } from "@/api/client";
import { useApiQuery } from "@/api/use-api-query";
import { useOptimisticMutation } from "@/api/use-optimistic-mutation";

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
};

export const useCurrentUser = () =>
  useApiQuery({
    queryKey: currentUserKeys.all(),
    queryFn: ({ signal }) => apiFetch("/me", currentUserSchema, { signal }),
  });

export const useRenameCurrentUser = () => {
  const { t } = useTranslation();

  return useOptimisticMutation({
    queryKey: currentUserKeys.all(),
    mutationFn: (name: string) =>
      apiFetch("/me", currentUserSchema, { method: "PATCH", body: { name } }),
    applyChange: (current: CurrentUser, name) => ({
      ...current,
      user: { ...current.user, name },
    }),
    failureMessage: t("account.renameFailed"),
  });
};
