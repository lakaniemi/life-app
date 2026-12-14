import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";

const storageKey = "sessionToken";

export type SessionState =
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "signedIn"; token: string };

// Outside React, because the API client that sends the token isn't a
// component.
let state: SessionState = { status: "loading" };
const listeners = new Set<() => void>();
const rejectionListeners = new Set<() => void>();

const update = (next: SessionState) => {
  state = next;
  listeners.forEach((listener) => listener());
};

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

// A token that can't be stored is dropped: keeping it would sign the user out
// at the next launch without warning.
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
  rejectionListeners.forEach((listener) => listener());
};
