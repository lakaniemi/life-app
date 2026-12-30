import { act, renderHook } from "@testing-library/react-native";

import { createExternalStore, useExternalStore } from "@/lib/external-store";

describe("createExternalStore", () => {
  test("holds a value and tells subscribers when it changes", () => {
    const store = createExternalStore(1);
    const listener = jest.fn();
    const unsubscribe = store.subscribe(listener);

    store.set(2);
    unsubscribe();
    store.set(3);

    expect(store.get()).toBe(3);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("useExternalStore", () => {
  test("re-renders a component when the value changes", async () => {
    const store = createExternalStore("a");
    const { result } = await renderHook(() => useExternalStore(store));
    expect(result.current).toBe("a");

    await act(() => {
      store.set("b");
    });

    expect(result.current).toBe("b");
  });
});
