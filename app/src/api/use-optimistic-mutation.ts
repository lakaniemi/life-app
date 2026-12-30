import {
  hashKey,
  useMutation,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { NetworkError } from "@/api/errors";
import { useSnackbar } from "@/ui/snackbar";

type OptimisticMutationOptions<TData, TVariables> = {
  // The cached query that the change shows in.
  queryKey: QueryKey;
  mutationFn: (variables: TVariables) => Promise<unknown>;
  // Returns the query's data with the change made, without modifying `data`.
  applyChange: (data: TData, variables: TVariables) => TData;
  // A full sentence, shown with Retry when saving fails. If the connection was
  // the cause, the snackbar adds that itself.
  failureMessage: string;
};

type PendingChange<TData> = {
  // The query's data without this change.
  before: TData | undefined;
  apply: (data: TData) => TData;
};

// Shows a change at once and saves it in the background. If saving fails, only
// that change is undone, and a snackbar offers Retry. Changes to the same
// query are saved one at a time, in the order they were made.
export const useOptimisticMutation = <TData, TVariables>({
  queryKey,
  mutationFn,
  applyChange,
  failureMessage,
}: OptimisticMutationOptions<TData, TVariables>) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const snackbar = useSnackbar();
  const scopeId = hashKey(queryKey);

  const pendingMutations = () =>
    queryClient.getMutationCache().findAll({
      status: "pending",
      predicate: (mutation) => mutation.options.scope?.id === scopeId,
    });

  // Returns whether anything the user sees was undone. Nothing is when a later
  // change replaced the failed one, as when renaming twice.
  const undo = (failed: PendingChange<TData>): boolean => {
    if (failed.before === undefined) {
      return true;
    }
    const laterChanges = pendingMutations()
      .map(
        (mutation) =>
          mutation.state.context as PendingChange<TData> | undefined,
      )
      .filter((change) => change !== undefined)
      .filter((change) => change !== failed);

    const withFailed = laterChanges.reduce(
      (data, change) => change.apply(data),
      failed.apply(failed.before),
    );
    let data: TData = failed.before;
    for (const change of laterChanges) {
      change.before = data;
      data = change.apply(data);
    }
    queryClient.setQueryData<TData>(queryKey, data);
    return hashKey([data]) !== hashKey([withFailed]);
  };

  const mutation = useMutation({
    scope: { id: scopeId },
    mutationFn,
    onMutate: async (variables: TVariables): Promise<PendingChange<TData>> => {
      // A refetch already under way could answer without the change.
      await queryClient.cancelQueries({ queryKey });
      const change: PendingChange<TData> = {
        before: queryClient.getQueryData<TData>(queryKey),
        apply: (data) => applyChange(data, variables),
      };
      if (change.before !== undefined) {
        queryClient.setQueryData<TData>(queryKey, change.apply(change.before));
      }
      return change;
    },
    onError: (error, variables, change) => {
      if (change && undo(change)) {
        const message =
          error instanceof NetworkError
            ? `${failureMessage} ${t("errors.checkConnection")}`
            : failureMessage;
        snackbar.show(message, {
          action: {
            label: t("common.retry"),
            onPress: () => {
              mutation.mutate(variables);
            },
          },
        });
      }
    },
    onSettled: () => {
      // This mutation still counts as pending itself. With others pending, a
      // refetch could answer without their changes; the last one refetches.
      if (pendingMutations().length === 1) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });

  return mutation;
};
