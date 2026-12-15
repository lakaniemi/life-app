import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { PaperProvider } from "react-native-paper";

import { apiFetch } from "@/api/client";
import { ApiError } from "@/api/errors";
import { AccountButton } from "@/features/session/account-button";
import { AccountPanel } from "@/features/session/account-panel";
import { useSession } from "@/features/session/session-provider";

jest.mock("@/api/client");
jest.mock("@/features/session/session-provider", () => ({
  useSession: jest.fn(),
}));

const apiFetchMock = jest.mocked(apiFetch);
const signOut = jest.fn();

beforeEach(() => {
  jest.mocked(useSession).mockReturnValue({
    status: "signedIn",
    signIn: jest.fn(),
    signOut,
  });
});

afterEach(() => {
  apiFetchMock.mockReset();
  jest.clearAllMocks();
});

// In a route tree, because opening and closing the panel is navigation.
const renderApp = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return renderRouter({
    _layout: () => (
      <PaperProvider>
        <QueryClientProvider client={queryClient}>
          <Stack />
        </QueryClientProvider>
      </PaperProvider>
    ),
    index: AccountButton,
    account: AccountPanel,
  });
};

const openPanel = async () => {
  await fireEvent.press(screen.getByRole("button", { name: "Account" }));
  return screen.findByText("Sign out");
};

describe("AccountButton", () => {
  test("opens the panel, with the user's name", async () => {
    apiFetchMock.mockResolvedValue({ user: { id: "u1", name: "Ellen" } });
    const app = await renderApp();

    await openPanel();

    expect(app.getPathname()).toBe("/account");
    expect(await screen.findByText("Ellen")).toBeOnTheScreen();
  });

  test("opens the panel while the user is still loading", async () => {
    apiFetchMock.mockReturnValue(new Promise(() => {}));
    await renderApp();

    expect(await openPanel()).toBeOnTheScreen();
  });

  test("opens the panel when loading the user failed", async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError(500, "internal", "Internal error"),
    );
    await renderApp();

    expect(await openPanel()).toBeOnTheScreen();
  });

  test("opens only one panel on a double tap", async () => {
    apiFetchMock.mockResolvedValue({ user: { id: "u1", name: "Ellen" } });
    const app = await renderApp();
    const button = screen.getByRole("button", { name: "Account" });

    await fireEvent.press(button);
    await fireEvent.press(button);
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));

    expect(app.getPathname()).toBe("/");
  });
});

describe("AccountPanel", () => {
  test("closes when tapped outside", async () => {
    apiFetchMock.mockResolvedValue({ user: { id: "u1", name: "Ellen" } });
    const app = await renderApp();
    await openPanel();

    await fireEvent.press(screen.getByRole("button", { name: "Close" }));

    expect(app.getPathname()).toBe("/");
    expect(screen.queryByText("Sign out")).toBeNull();
  });

  test("signs out", async () => {
    apiFetchMock.mockResolvedValue({ user: { id: "u1", name: "Ellen" } });
    await renderApp();

    await fireEvent.press(await openPanel());

    expect(signOut).toHaveBeenCalledTimes(1);
  });
});
