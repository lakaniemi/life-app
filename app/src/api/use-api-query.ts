import {
  useQuery,
  type QueryKey,
  type UseQueryOptions,
} from "@tanstack/react-query";
import { useIsFocused } from "expo-router";

// React Navigation keeps the screens below the top of the stack mounted, so
// their queries would stay active and refetch though nobody sees them.
export const useApiQuery = <
  TQueryFnData,
  TError = Error,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
>(
  options: UseQueryOptions<TQueryFnData, TError, TData, TQueryKey>,
) => {
  const isFocused = useIsFocused();
  return useQuery({ ...options, subscribed: isFocused });
};

// For data the root layout depends on. It isn't a screen, so it has no focus
// to follow.
export const useAppWideQuery = useQuery;
