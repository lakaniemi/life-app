import { z } from "zod";

import { apiFetch } from "@/api/client";
import { useApiQuery } from "@/api/use-api-query";

const userSchema = z.object({
  id: z.string(),
  name: z.string(),
});

const nonceSchema = z.object({ nonce: z.string() });

const googleLoginSchema = z.object({
  token: z.string(),
  user: userSchema,
});

// GET /me also returns the user's families, which the families slice will
// add here. Until then zod drops them.
const currentUserSchema = z.object({ user: userSchema });

// Sign-in and sign-out are plain functions, not TanStack mutations: there's no
// cached data to update, and a retried POST /auth/google would fail anyway,
// because the first attempt already consumed the nonce.

// A fresh, single-use nonce for one Google sign-in attempt (docs/AUTH.md).
export const requestNonce = async () =>
  (await apiFetch("/auth/nonce", nonceSchema, { method: "POST" })).nonce;

// Exchanges Google's ID token for our own session token.
export const loginWithGoogle = (idToken: string) =>
  apiFetch("/auth/google", googleLoginSchema, {
    method: "POST",
    body: { idToken },
  });

// Ends the session in the API. Sent with the current token, like any request.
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
