import {
  QueryClient,
  QueryClientProvider,
  useQuery, // eslint-disable-line no-restricted-imports -- no screen to focus here
} from "@tanstack/react-query";
import {
  act,
  fireEvent,
  renderHook,
  screen,
} from "@testing-library/react-native";
import type { ReactNode } from "react";
import { PaperProvider } from "react-native-paper";

import { NetworkError } from "@/api/errors";
import { useOptimisticMutation } from "@/api/use-optimistic-mutation";
import { SnackbarProvider } from "@/ui/snackbar";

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

const saveItem = ({ id, value }: Change) =>
  new Promise<void>((resolve, reject) => {
    requests.push({
      id,
      value,
      succeed: () => {
        serverItems = { ...serverItems, [id]: value };
        resolve();
      },
      fail: (error = new Error("failed")) => reject(error),
    });
  });

let queryClient: QueryClient;

// TanStack Query batches its updates to components in a timeout, which act
// alone doesn't wait for.
const actAndSettle = (action: () => void = () => undefined) =>
  act(async () => {
    action();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

const renderItems = async () => {
  const { result } = await renderHook(
    () => ({
      items: useQuery({ queryKey, queryFn: fetchItems }).data,
      save: useOptimisticMutation({
        queryKey,
        mutationFn: saveItem,
        applyChange: (items: Items, { id, value }: Change) => ({
          ...items,
          [id]: value,
        }),
        failureMessage,
      }).mutate,
    }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <PaperProvider>
          <SnackbarProvider>
            <QueryClientProvider client={queryClient}>
              {children}
            </QueryClientProvider>
          </SnackbarProvider>
        </PaperProvider>
      ),
    },
  );
  await actAndSettle();
  return {
    items: () => result.current.items,
    save: (id: string, value: string) =>
      actAndSettle(() => result.current.save({ id, value })),
  };
};

const succeed = (index: number) =>
  actAndSettle(() => requests[index].succeed());
const fail = (index: number, error?: Error) =>
  actAndSettle(() => requests[index].fail(error));

beforeEach(() => {
  serverItems = { a: "old a", b: "old b" };
  requests = [];
  fetchItems.mockReset();
  fetchItems.mockImplementation(async () => serverItems);
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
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

    await fireEvent.press(screen.getByRole("button", { name: "Retry" }));
    await actAndSettle();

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
    const { items, save } = await renderItems();
    let answer: (items: Items) => void = () => undefined;
    fetchItems.mockReturnValueOnce(
      new Promise((resolve) => (answer = resolve)),
    );
    await actAndSettle(() => void queryClient.invalidateQueries({ queryKey }));

    await save("a", "new a");
    await actAndSettle(() => answer({ a: "old a", b: "old b" }));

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
