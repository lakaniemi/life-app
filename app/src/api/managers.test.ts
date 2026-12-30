import {
  focusManager,
  onlineManager,
  QueryObserver,
} from "@tanstack/react-query";
import { waitFor } from "@testing-library/react-native";
import {
  addNetworkStateListener,
  getNetworkStateAsync,
  type NetworkState,
} from "expo-network";
import { AppState, type AppStateStatus } from "react-native";

import { connectQueryManagers } from "@/api/managers";
import { createTestQueryClient } from "@/testing/query-client";
import { deferred } from "@/testing/promises";

jest.mock("expo-network", () => ({
  addNetworkStateListener: jest.fn(),
  getNetworkStateAsync: jest.fn(),
}));

let firstReading: ReturnType<typeof deferred<NetworkState>>;
let changeNetwork: (state: NetworkState) => void;
let changeAppState: (state: AppStateStatus) => void;

beforeEach(() => {
  firstReading = deferred<NetworkState>();
  jest.mocked(getNetworkStateAsync).mockReturnValue(firstReading.promise);
  jest.mocked(addNetworkStateListener).mockImplementation((listener) => {
    changeNetwork = listener;
    return { remove: jest.fn() };
  });
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, listener) => {
    changeAppState = listener;
    return { remove: jest.fn() } as ReturnType<
      typeof AppState.addEventListener
    >;
  });

  connectQueryManagers();
});

afterEach(() => {
  onlineManager.setOnline(true);
  focusManager.setFocused(undefined);
});

describe("connectQueryManagers", () => {
  test("starts offline when the first reading has no connection", async () => {
    firstReading.resolve({ isConnected: false });
    await firstReading.promise;

    expect(onlineManager.isOnline()).toBe(false);
  });

  test("follows the network as it changes", () => {
    changeNetwork({ isConnected: false });
    expect(onlineManager.isOnline()).toBe(false);

    changeNetwork({ isConnected: true });
    expect(onlineManager.isOnline()).toBe(true);
  });

  test("counts a connection it can't tell as connected", () => {
    changeNetwork({ isConnected: false });

    changeNetwork({});

    expect(onlineManager.isOnline()).toBe(true);
  });

  test("keeps a change that came before the first reading", async () => {
    changeNetwork({ isConnected: false });

    firstReading.resolve({ isConnected: true });
    await firstReading.promise;

    expect(onlineManager.isOnline()).toBe(false);
  });

  test("stays online when the first reading fails", async () => {
    firstReading.reject(new Error("no reading"));
    await firstReading.promise.catch(() => {});

    expect(onlineManager.isOnline()).toBe(true);
  });

  test("refetches stale queries when the app returns to the foreground", async () => {
    const queryClient = createTestQueryClient();
    queryClient.mount();
    const queryFn = jest.fn().mockResolvedValue("answer");
    const observer = new QueryObserver(queryClient, {
      queryKey: ["question"],
      queryFn,
    });
    const unsubscribe = observer.subscribe(() => {});
    await waitFor(() => {
      expect(observer.getCurrentResult().isSuccess).toBe(true);
    });

    changeAppState("background");
    expect(queryFn).toHaveBeenCalledTimes(1);

    changeAppState("active");
    await waitFor(() => {
      expect(queryFn).toHaveBeenCalledTimes(2);
    });

    unsubscribe();
    queryClient.unmount();
  });
});
