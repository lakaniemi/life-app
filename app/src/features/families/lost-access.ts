import { hashKey, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import { useTranslation } from "react-i18next";

import { onForbiddenOrNotFound } from "@/api/client";
import {
  familyKeys,
  type Families,
  type Family,
} from "@/features/families/api";
import { useSnackbar } from "@/ui/snackbar";

const listHash = hashKey(familyKeys.list());

// A 403 or 404 inside a family may mean the user is no longer in it, so the
// families list is asked. A fetched list that drops a family says so, and the
// route guard takes over. Leaving and deleting set the list themselves
// (manually), so they don't count.
export const useNoticeLostAccess = () => {
  const queryClient = useQueryClient();
  const snackbar = useSnackbar();
  const { t } = useTranslation();

  useEffect(
    () =>
      onForbiddenOrNotFound((path) => {
        if (path.startsWith("/families/")) {
          void queryClient.invalidateQueries({ queryKey: familyKeys.list() });
        }
      }),
    [queryClient],
  );

  const showLost = useEffectEvent((family: Family) => {
    snackbar.show(t("family.noLongerIn", { name: family.name }));
  });

  useEffect(() => {
    const cache = queryClient.getQueryCache();
    let previous = cache.get<Families>(listHash)?.state.data;

    return cache.subscribe((event) => {
      // Observer events for a change come before its "updated" one, with the
      // new data already in place. After sign-out clears the cache, the list
      // is "added" again without data, so the next user starts afresh.
      if (
        event.query.queryHash !== listHash ||
        (event.type !== "added" && event.type !== "updated")
      ) {
        return;
      }
      const current = event.query.state.data as Families | undefined;
      const isFetched =
        event.type === "updated" &&
        event.action.type === "success" &&
        !event.action.manual;
      if (isFetched && previous && current) {
        const stillIn = new Set(current.families.map(({ id }) => id));
        previous.families
          .filter(({ id }) => !stillIn.has(id))
          .forEach((family) => {
            showLost(family);
          });
      }
      previous = current;
    });
  }, [queryClient]);
};
