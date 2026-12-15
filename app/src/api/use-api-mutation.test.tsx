import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { NetworkError } from "@/api/errors";
import { createQueryClient } from "@/api/query-client";
import { clearSessionToken, setSessionToken } from "@/api/session-token";
import { useApiMutation } from "@/api/use-api-mutation";

jest.mock("expo-secure-store", () => ({
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

const mutationFn = jest.fn<Promise<string>, [string]>();
const onSuccess = jest.fn();
const onError = jest.fn();
const onSettled = jest.fn();

let queryClient: ReturnType<typeof createQueryClient>;

const renderMutation = async () => {
  const { result } = await renderHook(
    () => useApiMutation({ mutationFn, onSuccess, onError, onSettled }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      ),
    },
  );
  return result;
};

// Longer than both retry delays (1 s and 2 s) together.
const waitOutRetries = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(10_000);
  });

beforeEach(async () => {
  jest.useFakeTimers();
  queryClient = createQueryClient();
  await setSessionToken("token-1");
});

afterEach(async () => {
  queryClient.clear();
  onlineManager.setOnline(true);
  jest.useRealTimers();
  jest.resetAllMocks();
  await act(clearSessionToken);
});

describe("useApiMutation", () => {
  test("retries a failed connection, then succeeds", async () => {
    mutationFn
      .mockRejectedValueOnce(new NetworkError("refused"))
      .mockResolvedValue("saved");
    const mutation = await renderMutation();

    await act(async () => mutation.current.mutate("a"));
    await waitOutRetries();

    expect(mutationFn).toHaveBeenCalledTimes(2);
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  test("fails while offline instead of waiting for the connection", async () => {
    onlineManager.setOnline(false);
    mutationFn.mockRejectedValue(new NetworkError("refused"));
    const mutation = await renderMutation();

    await act(async () => mutation.current.mutate("a"));
    await waitOutRetries();

    expect(mutationFn).toHaveBeenCalledTimes(3);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  test("doesn't retry as the next user", async () => {
    mutationFn.mockRejectedValue(new NetworkError("refused"));
    const mutation = await renderMutation();
    await act(async () => mutation.current.mutate("a"));
    expect(mutationFn).toHaveBeenCalledTimes(1);

    await act(async () => {
      await clearSessionToken();
      queryClient.clear();
    });
    await act(() => setSessionToken("token-2"));
    await waitOutRetries();

    expect(mutationFn).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
    expect(onSettled).not.toHaveBeenCalled();
  });

  test("ignores an answer that arrives after signing out", async () => {
    let answer: (value: string) => void = () => undefined;
    mutationFn.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const mutation = await renderMutation();
    await act(async () => mutation.current.mutate("a"));

    await act(clearSessionToken);
    await act(async () => answer("saved"));

    expect(onSuccess).not.toHaveBeenCalled();
    expect(onSettled).not.toHaveBeenCalled();
  });
});
