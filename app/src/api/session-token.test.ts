import { act, renderHook } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";

import {
  clearSessionToken,
  getSessionToken,
  loadSessionToken,
  notifySessionRejected,
  onSessionRejected,
  setSessionToken,
  useSessionToken,
} from "@/api/session-token";

jest.mock("expo-secure-store", () => {
  const stored = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => stored.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      stored.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      stored.delete(key);
    }),
  };
});

beforeEach(async () => {
  await clearSessionToken();
});

test("loads the stored token", async () => {
  await SecureStore.setItemAsync("sessionToken", "stored-token");

  await loadSessionToken();

  expect(getSessionToken()).toBe("stored-token");
});

test("loads null when nothing is stored", async () => {
  await loadSessionToken();

  expect(getSessionToken()).toBeNull();
});

test("loads null and deletes the entry when it can't be read", async () => {
  jest
    .mocked(SecureStore.getItemAsync)
    .mockRejectedValueOnce(new Error("Could not decrypt"));

  await loadSessionToken();

  expect(getSessionToken()).toBeNull();
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith("sessionToken");
});

test("stores a new token and clears it", async () => {
  await setSessionToken("new-token");
  expect(await SecureStore.getItemAsync("sessionToken")).toBe("new-token");

  await clearSessionToken();
  expect(getSessionToken()).toBeNull();
  expect(await SecureStore.getItemAsync("sessionToken")).toBeNull();
});

test("re-renders a component when the token changes", async () => {
  const { result } = await renderHook(useSessionToken);
  expect(result.current).toBeNull();

  await act(() => setSessionToken("new-token"));

  expect(result.current).toBe("new-token");
});

test("tells the listeners when the current token is rejected", async () => {
  const listener = jest.fn();
  const unsubscribe = onSessionRejected(listener);
  await setSessionToken("current-token");

  notifySessionRejected("current-token");
  unsubscribe();
  notifySessionRejected("current-token");

  expect(listener).toHaveBeenCalledTimes(1);
});

test("ignores the rejection of a token that is no longer current", async () => {
  const listener = jest.fn();
  const unsubscribe = onSessionRejected(listener);
  await setSessionToken("new-token");

  notifySessionRejected("old-token");
  unsubscribe();

  expect(listener).not.toHaveBeenCalled();
});
