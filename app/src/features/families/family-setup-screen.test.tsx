import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { apiFetch } from "@/api/client";
import { NetworkError } from "@/api/errors";
import { renderWithQueryClient } from "@/api/test-utils";
import { FamilySetupScreen } from "@/features/families/family-setup-screen";
import { useSession } from "@/features/session/session-provider";

jest.mock("@/api/client");
jest.mock("@/features/session/session-provider", () => ({
  useSession: jest.fn(),
}));

const mockRouter = { push: jest.fn() };
jest.mock("expo-router", () => ({
  ...jest.requireActual("expo-router"),
  useIsFocused: () => true,
  useRouter: () => mockRouter,
}));

const signOut = jest.fn();
const listFamilies = jest.fn();

let answerMe: (userName: string) => void;

beforeEach(() => {
  jest
    .mocked(useSession)
    .mockReturnValue({ status: "signedIn", signIn: jest.fn(), signOut });
  listFamilies.mockResolvedValue({ families: [] });
  const me = new Promise((resolve) => {
    answerMe = (name) => resolve({ user: { id: "u1", name } });
  });
  jest
    .mocked(apiFetch)
    .mockImplementation((path) => (path === "/me" ? me : listFamilies()));
});

afterEach(() => {
  jest.mocked(apiFetch).mockReset();
  listFamilies.mockReset();
  signOut.mockReset();
  mockRouter.push.mockReset();
  onlineManager.setOnline(true);
});

const createCard = "Create a family";
const joinCard = "Join a family";

describe("FamilySetupScreen", () => {
  test("shows loading, not the choice, until the families are known", async () => {
    listFamilies.mockReturnValue(new Promise(() => {}));

    await renderWithQueryClient(<FamilySetupScreen />);

    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
    expect(screen.queryByText(createCard)).toBeNull();
    expect(screen.queryByText(joinCard)).toBeNull();
  });

  test("shows an error, not the choice, when loading fails, and Retry loads again", async () => {
    listFamilies.mockRejectedValueOnce(new NetworkError("no response"));

    await renderWithQueryClient(<FamilySetupScreen />);

    const retry = await screen.findByRole("button", { name: "Retry" });
    expect(screen.queryByText(createCard)).toBeNull();
    expect(screen.queryByText(joinCard)).toBeNull();

    await fireEvent.press(retry);

    expect(await screen.findByText(createCard)).toBeOnTheScreen();
  });

  test("says it's offline, and loads once back online", async () => {
    onlineManager.setOnline(false);

    await renderWithQueryClient(<FamilySetupScreen />);

    expect(screen.getByText(/You're offline/)).toBeOnTheScreen();
    expect(screen.queryByText(createCard)).toBeNull();
    expect(screen.queryByText(joinCard)).toBeNull();

    await act(() => onlineManager.setOnline(true));

    expect(await screen.findByText(createCard)).toBeOnTheScreen();
  });

  test("offers sign-out and shows the banner, also before the families are known", async () => {
    listFamilies.mockReturnValue(new Promise(() => {}));

    await renderWithQueryClient(
      <FamilySetupScreen banner={<Text>Update available</Text>} />,
    );
    await act(async () => answerMe("Ellen Ripley"));

    expect(screen.getByText("Update available")).toBeOnTheScreen();
    expect(
      await screen.findByText("Signed in as Ellen Ripley"),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Sign out" }));

    expect(signOut).toHaveBeenCalledTimes(1);
  });

  test.each([
    { card: createCard, path: "/create-family" },
    { card: joinCard, path: "/join-with-invite" },
  ])('opens $path from "$card"', async ({ card, path }) => {
    await renderWithQueryClient(<FamilySetupScreen />);

    await fireEvent.press(await screen.findByText(card));

    expect(mockRouter.push).toHaveBeenCalledWith(path);
  });
});
