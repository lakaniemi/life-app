import {
  useMutation,
  type MutationFunctionContext,
  type UseMutationOptions,
} from "@tanstack/react-query";

import { getSessionToken, useSessionState } from "@/api/session-token";

type ApiMutationOptions<TData, TVariables, TOnMutateResult> = Omit<
  UseMutationOptions<TData, Error, TVariables, TOnMutateResult>,
  "meta" | "mutationFn"
> & {
  mutationFn: (variables: TVariables) => Promise<TData>;
};

// A mutation belongs to the session it started in. Clearing the query client
// on sign-out only forgets mutations: a waiting retry still runs, and
// apiFetch would send it with the next user's token. So each attempt and
// callback first checks that the session is still the same.
export const useApiMutation = <
  TData,
  TVariables = void,
  TOnMutateResult = unknown,
>({
  mutationFn,
  onSuccess,
  onError,
  onSettled,
  ...options
}: ApiMutationOptions<TData, TVariables, TOnMutateResult>) => {
  const session = useSessionState();

  return useMutation<TData, Error, TVariables, TOnMutateResult>({
    ...options,
    // Read from meta, not from this closure: a render replaces the functions
    // of a running mutation, but its meta stays what it was at the start.
    meta: {
      sessionToken: session.status === "signedIn" ? session.token : undefined,
    },
    mutationFn: async (variables, context) => {
      if (!isSessionCurrent(context)) {
        throw new Error("The session this mutation started in has ended");
      }
      return mutationFn(variables);
    },
    onSuccess: (data, variables, result, context) =>
      isSessionCurrent(context)
        ? onSuccess?.(data, variables, result, context)
        : undefined,
    onError: (error, variables, result, context) =>
      isSessionCurrent(context)
        ? onError?.(error, variables, result, context)
        : undefined,
    onSettled: (data, error, variables, result, context) =>
      isSessionCurrent(context)
        ? onSettled?.(data, error, variables, result, context)
        : undefined,
  });
};

const isSessionCurrent = ({ meta }: MutationFunctionContext) =>
  meta?.sessionToken !== undefined && meta.sessionToken === getSessionToken();
