import * as SecureStore from "expo-secure-store";

import { createExternalStore, useExternalStore } from "@/lib/external-store";

const storageKey = "sessionToken";

export type SessionState =
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "signedIn"; token: string };

const store = createExternalStore<SessionState>({ status: "loading" });
const rejectionListeners = new Set<() => void>();

// One write at a time, in order, so that a quick sign-in and sign-out can't
// leave the old token on disk.
let lastWrite: Promise<void> = Promise.resolve();

const writeInOrder = (write: () => Promise<void>) => {
  const result = lastWrite.then(write);
  lastWrite = result.catch(() => undefined);
  return result;
};

// Reads storage only while loading: after that, storage follows memory, and a
// read could return a value that is being replaced. A value that can't be
// decrypted (e.g. its Keystore key was lost) counts as signed out.
export const loadSessionToken = async () => {
  if (store.get().status !== "loading") {
    return;
  }
  let stored: string | null;
  try {
    stored = await SecureStore.getItemAsync(storageKey);
  } catch {
    stored = null;
    await SecureStore.deleteItemAsync(storageKey).catch(() => undefined);
  }
  store.set(
    stored ? { status: "signedIn", token: stored } : { status: "signedOut" },
  );
};

// Lets a sign-in whose write finishes after a later sign-out stay signed out.
let latestChange = 0;

// The token becomes current only once it's stored: signing in already shows
// the app, and a failed write would then take it away again, while the
// sign-in screen that could explain why is gone.
export const setSessionToken = async (token: string) => {
  const change = ++latestChange;
  await writeInOrder(() => SecureStore.setItemAsync(storageKey, token));
  if (change === latestChange) {
    store.set({ status: "signedIn", token });
  }
};

export const clearSessionToken = async () => {
  latestChange++;
  store.set({ status: "signedOut" });
  await writeInOrder(() => SecureStore.deleteItemAsync(storageKey));
};

export const getSessionState = store.get;

export const getSessionToken = () => {
  const state = store.get();
  return state.status === "signedIn" ? state.token : undefined;
};

export const useSessionState = () => useExternalStore(store);

// api/ can't import the session feature, so the feature registers its cleanup
// here.
export const onSessionRejected = (listener: () => void) => {
  rejectionListeners.add(listener);
  return () => {
    rejectionListeners.delete(listener);
  };
};

// Only the current token counts. A 401 for a token that has since been
// replaced is ignored, and so are the 401s of parallel requests once the
// first one has signed out.
export const notifySessionRejected = (sentToken: string) => {
  if (sentToken !== getSessionToken()) {
    return;
  }
  rejectionListeners.forEach((listener) => {
    listener();
  });
};
