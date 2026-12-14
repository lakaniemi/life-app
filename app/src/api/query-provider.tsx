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

// A new app version starts with an empty cache instead of reading data cached
// under older schemas. Every change ships as a new APK, so the APK's version
// identifies exactly what runs.
const buster = `${nativeApplicationVersion}+${nativeBuildVersion}`;

type QueryProviderProps = {
  children: ReactNode;
  // Called when a query fails while showing earlier data.
  onRefreshError: () => void;
};

// The query client, with its cache persisted on the device so the app starts
// with the last data it loaded, and shows it while offline.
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

  // The splash screen stays up until the cache is restored (useIsRestoring),
  // so a screen never flashes its loading state before the cached data.
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: cacheMaxAge,
        buster,
        dehydrateOptions: { shouldDehydrateQuery: shouldPersistQuery },
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
};

// Empties the cache, both in memory and on the device, so that nothing from
// one session is shown in the next.
export const useClearQueryCache = () => {
  const queryClient = useQueryClient();

  return async () => {
    queryClient.clear();
    await persister.removeClient();
  };
};
