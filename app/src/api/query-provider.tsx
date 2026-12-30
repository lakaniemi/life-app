import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { useQueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { nativeApplicationVersion, nativeBuildVersion } from "expo-application";
import { useEffect, useState, type ReactNode } from "react";

import { connectQueryManagers } from "@/api/managers";
import {
  cacheMaxAge,
  createQueryClient,
  shouldPersistQuery,
  subscribeToRefreshErrors,
} from "@/api/query-client";

connectQueryManagers();

const persister = createAsyncStoragePersister({ storage: AsyncStorage });

// A new app version starts with an empty cache, not data cached under older
// schemas.
const buster = [nativeApplicationVersion, nativeBuildVersion].join("+");

type QueryProviderProps = {
  children: ReactNode;
  onRefreshError: () => void;
};

export const QueryProvider = ({
  children,
  onRefreshError,
}: QueryProviderProps) => {
  const [queryClient] = useState(createQueryClient);

  // Resubscribes when the callback changes, so the latest one is always
  // called. That also restarts the throttle, which at worst lets one extra
  // snackbar through.
  useEffect(
    () => subscribeToRefreshErrors(queryClient, onRefreshError),
    [queryClient, onRefreshError],
  );

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: cacheMaxAge,
        buster,
        dehydrateOptions: {
          shouldDehydrateQuery: shouldPersistQuery,
          // The default saves paused mutations. Restored at the next launch,
          // one would block every later mutation in its scope.
          shouldDehydrateMutation: () => false,
        },
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
};

export const useClearQueryCache = () => {
  const queryClient = useQueryClient();

  return async () => {
    queryClient.clear();
    await persister.removeClient();
  };
};
