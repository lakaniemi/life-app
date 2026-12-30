const mockStorage = new Map<string, string>();
const mockSecureStore = {
  getItemAsync: jest.fn((key: string) =>
    Promise.resolve(mockStorage.get(key) ?? null),
  ),
  setItemAsync: jest.fn((key: string, value: string) => {
    mockStorage.set(key, value);
    return Promise.resolve();
  }),
  deleteItemAsync: jest.fn((key: string) => {
    mockStorage.delete(key);
    return Promise.resolve();
  }),
};
jest.mock("expo-secure-store", () => mockSecureStore);

type SessionTokenModule = typeof import("@/api/session-token");

// A fresh copy per test, because the module reads storage only while loading.
const loadModule = () => {
  let fresh: unknown;
  jest.isolateModules(() => {
    fresh = jest.requireActual<SessionTokenModule>("@/api/session-token");
  });
  return fresh as SessionTokenModule;
};

beforeEach(() => {
  mockStorage.clear();
});

describe("loadSessionToken", () => {
  test("is loading until the stored token is read", () => {
    const store = loadModule();

    expect(store.getSessionState()).toEqual({ status: "loading" });
    expect(store.getSessionToken()).toBeUndefined();
  });

  test("loads the stored token", async () => {
    mockStorage.set("sessionToken", "stored-token");
    const store = loadModule();

    await store.loadSessionToken();

    expect(store.getSessionState()).toEqual({
      status: "signedIn",
      token: "stored-token",
    });
    expect(store.getSessionToken()).toBe("stored-token");
  });

  test("is signed out when nothing is stored", async () => {
    const store = loadModule();

    await store.loadSessionToken();

    expect(store.getSessionState()).toEqual({ status: "signedOut" });
  });

  test("is signed out, and deletes the entry, when it can't be read", async () => {
    mockSecureStore.getItemAsync.mockRejectedValueOnce(
      new Error("Could not decrypt"),
    );
    const store = loadModule();

    await store.loadSessionToken();

    expect(store.getSessionState()).toEqual({ status: "signedOut" });
    expect(mockSecureStore.deleteItemAsync).toHaveBeenCalledWith(
      "sessionToken",
    );
  });

  test("reads storage only once", async () => {
    mockStorage.set("sessionToken", "old-token");
    const store = loadModule();
    await store.loadSessionToken();
    mockStorage.set("sessionToken", "new-token");

    await store.loadSessionToken();

    expect(store.getSessionToken()).toBe("old-token");
    expect(mockSecureStore.getItemAsync).toHaveBeenCalledTimes(1);
  });
});

describe("setSessionToken and clearSessionToken", () => {
  test("store a new token and clear it", async () => {
    const store = loadModule();

    await store.setSessionToken("new-token");
    expect(mockStorage.get("sessionToken")).toBe("new-token");

    await store.clearSessionToken();
    expect(store.getSessionState()).toEqual({ status: "signedOut" });
    expect(mockStorage.has("sessionToken")).toBe(false);
  });

  test("write storage in the order of the changes", async () => {
    let finishSet = () => {};
    mockSecureStore.setItemAsync.mockImplementationOnce(
      (key, value) =>
        new Promise((resolve) => {
          finishSet = () => {
            mockStorage.set(key, value);
            resolve();
          };
        }),
    );
    const store = loadModule();

    const set = store.setSessionToken("new-token");
    const clear = store.clearSessionToken();
    await Promise.resolve();
    expect(mockSecureStore.deleteItemAsync).not.toHaveBeenCalled();
    finishSet();
    await Promise.all([set, clear]);

    expect(mockStorage.has("sessionToken")).toBe(false);
    expect(store.getSessionState()).toEqual({ status: "signedOut" });
  });

  test("make a token current only once it's stored", async () => {
    let finishSet = () => {};
    mockSecureStore.setItemAsync.mockReturnValueOnce(
      new Promise((resolve) => (finishSet = resolve)),
    );
    const store = loadModule();
    await store.loadSessionToken();

    const set = store.setSessionToken("new-token");
    await Promise.resolve();
    expect(store.getSessionState()).toEqual({ status: "signedOut" });
    finishSet();
    await set;

    expect(store.getSessionToken()).toBe("new-token");
  });

  test("don't sign in with a token that can't be stored, and pass the error on", async () => {
    mockSecureStore.setItemAsync.mockRejectedValueOnce(new Error("Keystore"));
    const store = loadModule();
    await store.loadSessionToken();

    await expect(store.setSessionToken("new-token")).rejects.toThrow(
      "Keystore",
    );

    expect(store.getSessionState()).toEqual({ status: "signedOut" });
    await store.setSessionToken("next-token");
    expect(mockStorage.get("sessionToken")).toBe("next-token");
  });
});

describe("notifySessionRejected", () => {
  test("tells the listeners when the current token is rejected", async () => {
    const store = loadModule();
    const listener = jest.fn();
    const unsubscribe = store.onSessionRejected(listener);
    await store.setSessionToken("current-token");

    store.notifySessionRejected("current-token");
    unsubscribe();
    store.notifySessionRejected("current-token");

    expect(listener).toHaveBeenCalledTimes(1);
  });

  test("ignores the rejection of a token that is no longer current", async () => {
    const store = loadModule();
    const listener = jest.fn();
    store.onSessionRejected(listener);
    await store.setSessionToken("new-token");

    store.notifySessionRejected("old-token");

    expect(listener).not.toHaveBeenCalled();
  });
});
