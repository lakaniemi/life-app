import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";

const storageKey = "sessionToken";

// The API's session token, held outside React because the API client, which
// sends it, isn't a component (like compat.ts). undefined until the stored
// value has been read, then the token or null when signed out.
let token: string | null | undefined;
const listeners = new Set<() => void>();
const rejectionListeners = new Set<() => void>();

const update = (next: string | null) => {
  token = next;
  listeners.forEach((listener) => listener());
};

// Reads the token from secure storage, once at launch. A value that can't be
// decrypted, such as after its Keystore key was lost, counts as signed out.
export const loadSessionToken = async () => {
  let stored: string | null;
  try {
    stored = await SecureStore.getItemAsync(storageKey);
  } catch {
    stored = null;
    await SecureStore.deleteItemAsync(storageKey).catch(() => undefined);
  }
  update(stored);
};

// The new value applies at once; storage is written after it.
export const setSessionToken = async (next: string) => {
  update(next);
  await SecureStore.setItemAsync(storageKey, next);
};

export const clearSessionToken = async () => {
  update(null);
  await SecureStore.deleteItemAsync(storageKey);
};

export const getSessionToken = () => token;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useSessionToken = () =>
  useSyncExternalStore(subscribe, () => token);

// Registers what to do when the API rejects the session. The session feature
// does the cleanup, which api/ can't import. Returns the unsubscribe function.
export const onSessionRejected = (listener: () => void) => {
  rejectionListeners.add(listener);
  return () => {
    rejectionListeners.delete(listener);
  };
};

// Called by the client on a 401 for a request that sent `sentToken`. Only the
// current token counts: a late 401 for a token already replaced by a new
// sign-in is ignored, and once the first 401 has cleared the token, those of
// parallel requests are too.
export const notifySessionRejected = (sentToken: string) => {
  if (sentToken !== token) {
    return;
  }
  rejectionListeners.forEach((listener) => listener());
};
