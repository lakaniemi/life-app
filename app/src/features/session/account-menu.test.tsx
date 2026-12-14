import { act, fireEvent, screen } from "@testing-library/react-native";
import { PaperProvider } from "react-native-paper";

import { apiFetch } from "@/api/client";
import { ApiError } from "@/api/errors";
import { renderWithQueryClient } from "@/api/test-utils";
import { AccountMenu } from "@/features/session/account-menu";
import { useSession } from "@/features/session/session-provider";

jest.mock("@/api/client");
jest.mock("@/features/session/session-provider", () => ({
  useSession: jest.fn(),
}));

const apiFetchMock = jest.mocked(apiFetch);
const signOut = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(useSession).mockReturnValue({
    status: "signedIn",
    signIn: jest.fn(),
    signOut,
  });
});

afterEach(() => {
  jest.useRealTimers();
  apiFetchMock.mockReset();
  jest.clearAllMocks();
});

// Paper's Menu runs its closing animation once on mount, and un-renders its
// contents when that ends, so opening it any earlier would close it again.
const menuAnimation = 300;

const renderMenu = async () => {
  await renderWithQueryClient(
    <PaperProvider>
      <AccountMenu />
    </PaperProvider>,
  );
  await act(() => jest.advanceTimersByTimeAsync(menuAnimation));
};

const avatar = () => screen.getByRole("button", { name: "Account" });

const openMenu = async () => {
  await fireEvent.press(avatar());
  return screen.findByText("Sign out");
};

describe("AccountMenu", () => {
  test("shows the initial of the user's name", async () => {
    apiFetchMock.mockResolvedValue({ user: { id: "u1", name: " ellen" } });

    await renderMenu();

    expect(await screen.findByText("E")).toBeOnTheScreen();
    expect(apiFetchMock).toHaveBeenCalledWith(
      "/me",
      expect.anything(),
      expect.anything(),
    );
  });

  test("opens while the user is still loading", async () => {
    apiFetchMock.mockReturnValue(new Promise(() => {}));

    await renderMenu();

    expect(await openMenu()).toBeOnTheScreen();
  });

  test("opens when loading the user failed", async () => {
    apiFetchMock.mockRejectedValue(
      new ApiError(500, "internal", "Internal error"),
    );

    await renderMenu();

    expect(await openMenu()).toBeOnTheScreen();
  });

  test("signs out, and closes the menu", async () => {
    apiFetchMock.mockResolvedValue({ user: { id: "u1", name: "Ellen" } });
    await renderMenu();

    await fireEvent.press(await openMenu());
    await act(() => jest.advanceTimersByTimeAsync(menuAnimation));

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Sign out")).toBeNull();
  });
});
