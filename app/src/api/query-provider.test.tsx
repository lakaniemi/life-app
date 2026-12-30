import AsyncStorage from "@react-native-async-storage/async-storage";
import type * as AsyncStorageMock from "@react-native-async-storage/async-storage/jest/async-storage-mock";
import {
  MutationObserver,
  onlineManager,
  useIsRestoring,
  useQueryClient,
} from "@tanstack/react-query";
import type { PersistedClient } from "@tanstack/react-query-persist-client";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { QueryProvider, useClearQueryCache } from "@/api/query-provider";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual<typeof AsyncStorageMock>(
    "@react-native-async-storage/async-storage/jest/async-storage-mock",
  ),
);
// Tested in managers.test.ts. Here the test sets the connection itself.
jest.mock("@/api/managers");

// What the device holds of the cache, if anything.
const storedCache = async () => {
  const [key] = await AsyncStorage.getAllKeys();
  const stored = key === undefined ? null : await AsyncStorage.getItem(key);
  return stored === null
    ? undefined
    : (JSON.parse(stored) as PersistedClient).clientState;
};

const renderInProvider = async () => {
  const { result } = await renderHook(
    () => ({
      queryClient: useQueryClient(),
      clearQueryCache: useClearQueryCache(),
      isRestoring: useIsRestoring(),
    }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryProvider onRefreshError={jest.fn()}>{children}</QueryProvider>
      ),
    },
  );
  // Nothing is saved before the stored cache has been read.
  await waitFor(() => {
    expect(result.current.isRestoring).toBe(false);
  });
  return result.current;
};

beforeEach(async () => {
  // The provider saves at most once a second.
  jest.useFakeTimers();
  await AsyncStorage.clear();
});

afterEach(() => {
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

describe("QueryProvider", () => {
  test("saves queries to the device, but not a mutation waiting for a connection", async () => {
    const { queryClient } = await renderInProvider();
    onlineManager.setOnline(false);
    const mutation = new MutationObserver(queryClient, {
      mutationFn: () => Promise.resolve(),
      // The app's mutations never wait (query-client.ts). One that did is
      // what TanStack Query would save by default.
      networkMode: "online",
    });
    void mutation.mutate();
    await waitFor(() => {
      expect(mutation.getCurrentResult().isPaused).toBe(true);
    });

    await act(() => queryClient.setQueryData(["items"], ["milk"]));

    await waitFor(async () => {
      expect((await storedCache())?.queries).toHaveLength(1);
    });
    expect((await storedCache())?.mutations).toEqual([]);
  });
});

describe("useClearQueryCache", () => {
  test("clears the cache and its copy on the device", async () => {
    const { queryClient, clearQueryCache } = await renderInProvider();
    await act(() => queryClient.setQueryData(["items"], ["milk"]));
    await waitFor(async () => {
      expect((await storedCache())?.queries).toHaveLength(1);
    });

    await act(() => clearQueryCache());

    expect(queryClient.getQueryData(["items"])).toBeUndefined();
    expect(await storedCache())?.toBeUndefined();
  });
});
