import { useSyncExternalStore } from "react";

// A value that lives outside React, for state that non-component code (such
// as the API client) reads or changes, and components re-render on.
export const createExternalStore = <T>(initial: T) => {
  let value = initial;
  const listeners = new Set<() => void>();

  return {
    get: () => value,
    set: (next: T) => {
      value = next;
      listeners.forEach((listener) => {
        listener();
      });
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};

export type ExternalStore<T> = ReturnType<typeof createExternalStore<T>>;

export const useExternalStore = <T>(store: ExternalStore<T>) =>
  useSyncExternalStore(store.subscribe, store.get);
