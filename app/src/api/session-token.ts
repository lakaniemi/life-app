import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";

const storageKey = "sessionToken";

export type SessionState =
  // The stored token hasn't been read yet.
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "signedIn"; token: string };

// Held outside React because the API client, which sends the token, isn't a
// component (like compat.ts).
let state: SessionState = { status: "loading" };
const listeners = new Set<() => void>();
const rejectionListeners = new Set<() => void>();

const update = (next: SessionState) => {
  state = next;
  listeners.forEach((listener) => listener());
};

// Storage writes run one at a time, in the order of the in-memory updates, so
// that a sign-in followed at once by a sign-out can't leave the old token on
// disk. A failed write doesn't stop the ones after it.
let lastWrite: Promise<void> = Promise.resolve();

const writeInOrder = (write: () => Promise<void>) => {
  const result = lastWrite.then(write);
  lastWrite = result.catch(() => undefined);
  return result;
};

// Reads the token from secure storage, once at launch. After that, storage
// only follows the in-memory state, so a later call (e.g. a remount) is a
// no-op rather than a chance to read back a value that is being replaced. A
// value that can't be decrypted, such as after its Keystore key was lost,
// counts as signed out.
export const loadSessionToken = async () => {
  if (state.status !== "loading") {
    return;
  }
  let stored: string | null;
  try {
    stored = await SecureStore.getItemAsync(storageKey);
  } catch {
    stored = null;
    await SecureStore.deleteItemAsync(storageKey).catch(() => undefined);
  }
  update(
    stored ? { status: "signedIn", token: stored } : { status: "signedOut" },
  );
};

// The new token applies at once, and storage is written after it. A token
// that can't be stored is dropped and the error passed on: keeping it would
// sign the user out at the next launch, with no warning.
export const setSessionToken = async (token: string) => {
  update({ status: "signedIn", token });
  try {
    await writeInOrder(() => SecureStore.setItemAsync(storageKey, token));
  } catch (error) {
    if (getSessionToken() === token) {
      update({ status: "signedOut" });
    }
    throw error;
  }
};

export const clearSessionToken = async () => {
  update({ status: "signedOut" });
  await writeInOrder(() => SecureStore.deleteItemAsync(storageKey));
};

export const getSessionState = () => state;

// The token to send, only while signed in.
export const getSessionToken = () =>
  state.status === "signedIn" ? state.token : undefined;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useSessionState = () =>
  useSyncExternalStore(subscribe, getSessionState);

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
// sign-in is ignored, and once the first 401 has signed out, those of
// parallel requests are too.
export const notifySessionRejected = (sentToken: string) => {
  if (sentToken !== getSessionToken()) {
    return;
  }
  rejectionListeners.forEach((listener) => listener());
};
