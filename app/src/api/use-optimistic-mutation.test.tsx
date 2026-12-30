// eslint-disable-next-line no-restricted-imports -- no screen to focus here
import { useQuery } from "@tanstack/react-query";
import { act, screen } from "@testing-library/react-native";

import { NetworkError } from "@/api/errors";
import { useOptimisticMutation } from "@/api/use-optimistic-mutation";
import { deferred } from "@/testing/promises";
import { press, renderHookWithProviders } from "@/testing/render-screen";

type Items = Record<string, string>;
type Change = { id: string; value: string };
type Request = Change & {
  succeed: () => void;
  fail: (error?: Error) => void;
};

const queryKey = ["items"];
const failureMessage = "Couldn't save the item.";

// A server that keeps the items. Each save waits until the test answers it.
let serverItems: Items;
let requests: Request[];
const fetchItems = jest.fn<Promise<Items>, []>();

const saveItem = ({ id, value }: Change) => {
  const { promise, resolve, reject } = deferred();
  requests.push({
    id,
    value,
    succeed: () => {
      serverItems = { ...serverItems, [id]: value };
      resolve();
    },
    fail: (error = new Error("failed")) => {
      reject(error);
    },
  });
  return promise;
};

// The items never go stale, so they're fetched again only when the mutation
// asks for it.
const renderItems = async () => {
  const { result, queryClient } = await renderHookWithProviders(() => ({
    items: useQuery({ queryKey, queryFn: fetchItems, staleTime: Infinity })
      .data,
    save: useOptimisticMutation({
      queryKey,
      mutationFn: saveItem,
      applyChange: (items: Items, { id, value }: Change) => ({
        ...items,
        [id]: value,
      }),
      failureMessage,
    }).mutate,
  }));
  return {
    queryClient,
    items: () => result.current.items,
    save: (id: string, value: string) =>
      act(() => {
        result.current.save({ id, value });
      }),
  };
};

const requestAt = (index: number): Request => {
  const request = requests[index];
  if (request === undefined) {
    throw new Error(`No request at index ${index}`);
  }
  return request;
};

const succeed = (index: number) =>
  act(() => {
    requestAt(index).succeed();
  });
const fail = (index: number, error?: Error) =>
  act(() => {
    requestAt(index).fail(error);
  });

beforeEach(() => {
  serverItems = { a: "old a", b: "old b" };
  requests = [];
  fetchItems.mockReset();
  fetchItems.mockImplementation(() => Promise.resolve(serverItems));
});

describe("useOptimisticMutation", () => {
  test("shows the change before it's saved, then refetches", async () => {
    const { items, save } = await renderItems();

    await save("a", "new a");

    expect(items()).toEqual({ a: "new a", b: "old b" });
    expect(serverItems.a).toBe("old a");
    expect(fetchItems).toHaveBeenCalledTimes(1);

    await succeed(0);

    expect(items()).toEqual({ a: "new a", b: "old b" });
    expect(fetchItems).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(failureMessage)).toBeNull();
  });

  test("undoes a change that fails, even when refetching fails too", async () => {
    const { items, save } = await renderItems();
    fetchItems.mockRejectedValue(new Error("offline"));

    await save("a", "new a");
    await fail(0);

    expect(items()).toEqual({ a: "old a", b: "old b" });
    expect(screen.getByText(failureMessage)).toBeOnTheScreen();
  });

  test("says so when the connection was the cause", async () => {
    const { save } = await renderItems();
    await save("a", "new a");

    await fail(0, new NetworkError("refused"));

    expect(
      screen.getByText(`${failureMessage} Check your connection.`),
    ).toBeOnTheScreen();
  });

  test("makes the change again on Retry", async () => {
    const { items, save } = await renderItems();
    await save("a", "new a");
    await fail(0);

    await press("Retry");

    expect(items()).toEqual({ a: "new a", b: "old b" });

    await succeed(1);

    expect(serverItems.a).toBe("new a");
  });

  test("saves changes one at a time, and refetches only after the last", async () => {
    const { items, save } = await renderItems();

    await save("a", "new a");
    await save("b", "new b");

    expect(items()).toEqual({ a: "new a", b: "new b" });
    expect(requests).toHaveLength(1);

    await succeed(0);

    expect(requests).toHaveLength(2);
    expect(fetchItems).toHaveBeenCalledTimes(1);

    await succeed(1);

    expect(serverItems).toEqual({ a: "new a", b: "new b" });
    expect(fetchItems).toHaveBeenCalledTimes(2);
  });

  test("undoes only the failed change, keeping a later one", async () => {
    const { items, save } = await renderItems();
    await save("a", "new a");
    await save("b", "new b");

    await fail(0);

    expect(items()).toEqual({ a: "old a", b: "new b" });
    expect(screen.getByText(failureMessage)).toBeOnTheScreen();
  });

  test("keeps an earlier saved change when a later one fails", async () => {
    const { items, save } = await renderItems();
    fetchItems.mockRejectedValue(new Error("offline"));
    await save("a", "new a");
    await save("b", "new b");

    await succeed(0);
    await fail(1);

    expect(items()).toEqual({ a: "new a", b: "old b" });
  });

  test("says nothing when a later change has replaced the failed one", async () => {
    const { items, save } = await renderItems();
    await save("a", "first");
    await save("a", "second");

    await fail(0);

    expect(items()).toEqual({ a: "second", b: "old b" });
    expect(screen.queryByText(failureMessage)).toBeNull();
  });

  test("restores the saved value when a change and its replacement both fail", async () => {
    const { items, save } = await renderItems();
    fetchItems.mockRejectedValue(new Error("offline"));
    await save("a", "first");
    await save("a", "second");

    await fail(0);
    await fail(1);

    expect(items()).toEqual({ a: "old a", b: "old b" });
    expect(screen.getByText(failureMessage)).toBeOnTheScreen();
  });

  test("ignores a refetch that started before the change", async () => {
    const { items, save, queryClient } = await renderItems();
    const refetch = deferred<Items>();
    fetchItems.mockReturnValueOnce(refetch.promise);
    await act(() => void queryClient.invalidateQueries({ queryKey }));

    await save("a", "new a");
    await act(() => {
      refetch.resolve({ a: "old a", b: "old b" });
    });

    expect(items()).toEqual({ a: "new a", b: "old b" });
  });

  test("still saves, and reports a failure, with nothing cached", async () => {
    fetchItems.mockRejectedValue(new Error("offline"));
    const { items, save } = await renderItems();

    await save("a", "new a");
    expect(items()).toBeUndefined();
    await fail(0);

    expect(items()).toBeUndefined();
    expect(screen.getByText(failureMessage)).toBeOnTheScreen();
  });
});
