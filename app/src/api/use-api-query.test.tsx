import {
  focusManager,
  QueryClientProvider,
  QueryObserver,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { useIsFocused } from "expo-router";
import type { ReactNode } from "react";

import { useApiQuery } from "@/api/use-api-query";
import { createTestQueryClient } from "@/testing/query-client";

jest.mock("expo-router", () => ({ useIsFocused: jest.fn() }));

const fetchItems = jest.fn<Promise<string[]>, []>();

// The hook on a focused screen, with its first answer in.
const renderOnFocusedScreen = async () => {
  jest.mocked(useIsFocused).mockReturnValue(true);
  const queryClient = createTestQueryClient();
  const hook = await renderHook(
    () => useApiQuery({ queryKey: ["items"], queryFn: fetchItems }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      ),
    },
  );
  await waitFor(() => expect(hook.result.current.isSuccess).toBe(true));

  const changeScreenFocus = (isFocused: boolean) => {
    jest.mocked(useIsFocused).mockReturnValue(isFocused);
    return hook.rerender(undefined);
  };

  return { queryClient, changeScreenFocus };
};

beforeEach(() => {
  fetchItems.mockResolvedValue(["milk"]);
});

afterEach(() => {
  focusManager.setFocused(undefined);
});

describe("useApiQuery", () => {
  test("refetches a stale query when its screen regains focus", async () => {
    const { changeScreenFocus } = await renderOnFocusedScreen();
    expect(fetchItems).toHaveBeenCalledTimes(1);

    await changeScreenFocus(false);
    await changeScreenFocus(true);

    await waitFor(() => expect(fetchItems).toHaveBeenCalledTimes(2));
  });

  test("leaves a screen out of focus alone when the app returns to the foreground", async () => {
    const { queryClient, changeScreenFocus } = await renderOnFocusedScreen();
    await changeScreenFocus(false);
    // A query that is in use, to tell when the refetches have started.
    const fetchOther = jest.fn().mockResolvedValue("other");
    const other = new QueryObserver(queryClient, {
      queryKey: ["other"],
      queryFn: fetchOther,
    });
    const unsubscribe = other.subscribe(() => {});
    await waitFor(() => expect(other.getCurrentResult().isSuccess).toBe(true));

    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    await waitFor(() => expect(fetchOther).toHaveBeenCalledTimes(2));
    expect(fetchItems).toHaveBeenCalledTimes(1);
    unsubscribe();
  });
});
