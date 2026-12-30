import { act, screen } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import * as SplashScreen from "expo-splash-screen";
import { Text } from "react-native";

import {
  SessionProvider,
  useSession,
} from "@/features/session/session-provider";
import { deferred } from "@/testing/promises";
import { renderScreen } from "@/testing/render-screen";

jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn() }));
jest.mock("expo-splash-screen", () => ({ hide: jest.fn() }));
jest.mock("@/modules/google-sign-in", () => ({
  __esModule: true,
  default: { signOut: jest.fn() },
}));
jest.mock("@/features/session/api", () => ({ logout: jest.fn() }));
jest.mock("@/api/query-provider", () => ({
  useClearQueryCache: () => jest.fn(),
}));

const Status = () => <Text>{useSession().status}</Text>;

// The only test in this file, because the token module reads storage only
// while loading, which it is once per file. The rest of the provider is tested
// in session-provider.test.tsx.
describe("SessionProvider", () => {
  test("renders nothing, under the splash screen, until the stored token is read", async () => {
    const read = deferred<string | null>();
    jest.mocked(SecureStore.getItemAsync).mockReturnValue(read.promise);

    await renderScreen(
      <SessionProvider>
        <Status />
      </SessionProvider>,
    );
    expect(screen.queryByText("signedIn")).toBeNull();
    expect(SplashScreen.hide).not.toHaveBeenCalled();

    await act(() => {
      read.resolve("stored-token");
    });

    expect(screen.getByText("signedIn")).toBeOnTheScreen();
    expect(SplashScreen.hide).toHaveBeenCalled();
  });
});
