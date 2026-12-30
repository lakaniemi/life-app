import { IsRestoringProvider } from "@tanstack/react-query";
import { act, screen } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import { Pressable, Text } from "react-native";

import {
  clearSessionToken,
  getSessionToken,
  notifySessionRejected,
  setSessionToken,
} from "@/api/session-token";
import { logout } from "@/features/session/api";
import {
  SessionProvider,
  useSession,
} from "@/features/session/session-provider";
import GoogleSignIn from "@/modules/google-sign-in";
import { press, renderScreen } from "@/testing/render-screen";
import { useSnackbar } from "@/ui/snackbar";

jest.mock("expo-secure-store", () => {
  const stored = new Map<string, string>();
  return {
    getItemAsync: jest.fn((key: string) =>
      Promise.resolve(stored.get(key) ?? null),
    ),
    setItemAsync: jest.fn((key: string, value: string) => {
      stored.set(key, value);
      return Promise.resolve();
    }),
    deleteItemAsync: jest.fn((key: string) => {
      stored.delete(key);
      return Promise.resolve();
    }),
  };
});
jest.mock("expo-splash-screen", () => ({ hide: jest.fn() }));
jest.mock("@/modules/google-sign-in", () => ({
  __esModule: true,
  default: { signOut: jest.fn() },
}));
jest.mock("@/features/session/api", () => ({ logout: jest.fn() }));

const mockClearQueryCache = jest.fn();
jest.mock("@/api/query-provider", () => ({
  useClearQueryCache: () => mockClearQueryCache,
}));

const Probe = () => {
  const { status, signIn, signOut } = useSession();
  const snackbar = useSnackbar();
  return (
    <>
      <Text>{status}</Text>
      <Pressable role="button" onPress={() => void signIn("new-token")}>
        <Text>Sign in</Text>
      </Pressable>
      <Pressable role="button" onPress={() => void signOut()}>
        <Text>Sign out</Text>
      </Pressable>
      <Pressable
        role="button"
        onPress={() => {
          snackbar.show("Couldn't save");
        }}
      >
        <Text>Show snackbar</Text>
      </Pressable>
    </>
  );
};

const renderProvider = () =>
  renderScreen(
    <SessionProvider>
      <Probe />
    </SessionProvider>,
  );

beforeEach(() => {
  jest.mocked(logout).mockResolvedValue(undefined);
  jest.mocked(GoogleSignIn.signOut).mockResolvedValue(undefined);
  mockClearQueryCache.mockResolvedValue(undefined);
});

afterEach(async () => {
  await clearSessionToken();
});

// Reading the stored token when the app starts is tested in
// session-provider-loading.test.tsx: the token module reads storage only
// once, so that test needs a file, and so a copy of the module, of its own.
describe("SessionProvider", () => {
  test("renders nothing until the cache is restored", async () => {
    await setSessionToken("stored-token");
    const renderRestoring = (isRestoring: boolean) => (
      <IsRestoringProvider value={isRestoring}>
        <SessionProvider>
          <Probe />
        </SessionProvider>
      </IsRestoringProvider>
    );

    const { rerender } = await renderScreen(renderRestoring(true));
    expect(screen.queryByText("signedIn")).toBeNull();

    await rerender(renderRestoring(false));
    expect(screen.getByText("signedIn")).toBeOnTheScreen();
  });

  test("signs in with a new token, after emptying the cache", async () => {
    await renderProvider();
    await screen.findByText("signedOut");

    await press("Sign in");

    expect(await screen.findByText("signedIn")).toBeOnTheScreen();
    expect(mockClearQueryCache).toHaveBeenCalled();
    expect(await SecureStore.getItemAsync("sessionToken")).toBe("new-token");
  });

  test("signs out in the API and at Google, then clears the session", async () => {
    const calls: string[] = [];
    jest.mocked(logout).mockImplementation(() => {
      calls.push(`logout with ${getSessionToken() ?? "no token"}`);
      return Promise.resolve();
    });
    jest.mocked(GoogleSignIn.signOut).mockImplementation(() => {
      calls.push("google sign-out");
      return Promise.resolve();
    });
    mockClearQueryCache.mockImplementation(() => {
      calls.push("clear cache");
      return Promise.resolve();
    });
    await setSessionToken("stored-token");
    await renderProvider();
    await screen.findByText("signedIn");

    await press("Sign out");

    expect(await screen.findByText("signedOut")).toBeOnTheScreen();
    expect(calls).toEqual([
      "logout with stored-token",
      "google sign-out",
      "clear cache",
    ]);
    expect(await SecureStore.getItemAsync("sessionToken")).toBeNull();
  });

  test("still clears the session when signing out in the API and at Google fails", async () => {
    jest.mocked(logout).mockRejectedValue(new Error("Network request failed"));
    jest.mocked(GoogleSignIn.signOut).mockRejectedValue(new Error("failed"));
    await setSessionToken("stored-token");
    await renderProvider();
    await screen.findByText("signedIn");

    await press("Sign out");

    expect(await screen.findByText("signedOut")).toBeOnTheScreen();
    expect(mockClearQueryCache).toHaveBeenCalled();
  });

  test("clears the snackbars, whose Retry belongs to the old session", async () => {
    await setSessionToken("stored-token");
    await renderProvider();
    await screen.findByText("signedIn");
    await press("Show snackbar");
    expect(screen.getByText("Couldn't save")).toBeOnTheScreen();

    await act(() => {
      notifySessionRejected("stored-token");
    });

    expect(screen.queryByText("Couldn't save")).toBeNull();
  });

  test("clears the session when the API rejects it", async () => {
    await setSessionToken("stored-token");
    await renderProvider();
    await screen.findByText("signedIn");

    await act(() => {
      notifySessionRejected("stored-token");
    });

    expect(screen.getByText("signedOut")).toBeOnTheScreen();
    expect(mockClearQueryCache).toHaveBeenCalled();
    expect(logout).not.toHaveBeenCalled();
  });
});
