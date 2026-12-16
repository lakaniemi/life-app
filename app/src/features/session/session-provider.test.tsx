import { IsRestoringProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import * as SplashScreen from "expo-splash-screen";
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
import { SnackbarProvider, useSnackbar } from "@/ui/snackbar";

jest.mock("expo-secure-store", () => {
  const stored = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => stored.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      stored.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      stored.delete(key);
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
      <Pressable role="button" onPress={() => snackbar.show("Couldn't save")}>
        <Text>Show snackbar</Text>
      </Pressable>
    </>
  );
};

const press = (name: string) =>
  fireEvent.press(screen.getByRole("button", { name }));

const renderProvider = () =>
  render(
    <SnackbarProvider>
      <SessionProvider>
        <Probe />
      </SessionProvider>
    </SnackbarProvider>,
  );

beforeEach(() => {
  jest.mocked(logout).mockResolvedValue(undefined);
  jest.mocked(GoogleSignIn.signOut).mockResolvedValue(undefined);
  mockClearQueryCache.mockResolvedValue(undefined);
});

afterEach(async () => {
  jest.clearAllMocks();
  await clearSessionToken();
});

describe("SessionProvider", () => {
  // Must run first: the token module reads storage only while loading. Later
  // tests set the token directly.
  test("renders nothing, under the splash screen, until the stored token is read", async () => {
    let finishRead: (value: string | null) => void = () => undefined;
    jest
      .mocked(SecureStore.getItemAsync)
      .mockReturnValueOnce(new Promise((resolve) => (finishRead = resolve)));

    await renderProvider();
    expect(screen.queryByText("signedIn")).toBeNull();
    expect(SplashScreen.hide).not.toHaveBeenCalled();

    await act(async () => finishRead("stored-token"));

    expect(screen.getByText("signedIn")).toBeOnTheScreen();
    expect(SplashScreen.hide).toHaveBeenCalled();
  });

  test("renders nothing until the cache is restored", async () => {
    await setSessionToken("stored-token");
    const renderRestoring = (isRestoring: boolean) => (
      <IsRestoringProvider value={isRestoring}>
        <SnackbarProvider>
          <SessionProvider>
            <Probe />
          </SessionProvider>
        </SnackbarProvider>
      </IsRestoringProvider>
    );

    const { rerender } = await render(renderRestoring(true));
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
    jest.mocked(logout).mockImplementation(async () => {
      calls.push(`logout with ${getSessionToken()}`);
    });
    jest.mocked(GoogleSignIn.signOut).mockImplementation(async () => {
      calls.push("google sign-out");
    });
    mockClearQueryCache.mockImplementation(async () => {
      calls.push("clear cache");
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

    await act(async () => notifySessionRejected("stored-token"));

    expect(screen.queryByText("Couldn't save")).toBeNull();
  });

  test("clears the session when the API rejects it", async () => {
    await setSessionToken("stored-token");
    await renderProvider();
    await screen.findByText("signedIn");

    await act(async () => notifySessionRejected("stored-token"));

    expect(screen.getByText("signedOut")).toBeOnTheScreen();
    expect(mockClearQueryCache).toHaveBeenCalled();
    expect(logout).not.toHaveBeenCalled();
  });
});
