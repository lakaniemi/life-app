import { act, fireEvent, screen } from "@testing-library/react-native";
import { getStringAsync } from "expo-clipboard";

import { apiFetch } from "@/api/client";
import { renderWithQueryClient } from "@/api/test-utils";
import { JoinWithInviteScreen } from "@/features/families/join-with-invite-screen";
import { TestPaperProvider } from "@/ui/test-utils";

jest.mock("@/api/client");
jest.mock("@/features/session/session-provider", () => ({
  useSession: () => ({ status: "signedIn", signOut: jest.fn() }),
}));
jest.mock("expo-clipboard", () => ({ getStringAsync: jest.fn() }));

const mockRouter = { push: jest.fn() };
jest.mock("expo-router", () => ({
  ...jest.requireActual("expo-router"),
  useIsFocused: () => true,
  useRouter: () => mockRouter,
}));

beforeEach(() => {
  jest
    .mocked(apiFetch)
    .mockResolvedValue({ user: { id: "u1", name: "Ellen Ripley" } });
});

afterEach(() => {
  jest.mocked(apiFetch).mockReset();
  jest.mocked(getStringAsync).mockReset();
  mockRouter.push.mockReset();
});

const message = "Join us!\nlifeapp://join?token=t0k3n\nSee you";

const linkField = () => screen.getByLabelText("Invite link");
const continueButton = () => screen.getByRole("button", { name: "Continue" });
const pasteButton = () =>
  screen.getByRole("button", { name: "Paste from clipboard" });

const renderScreen = () =>
  renderWithQueryClient(
    <TestPaperProvider>
      <JoinWithInviteScreen />
    </TestPaperProvider>,
  );

describe("JoinWithInviteScreen", () => {
  test("opens the invite in a pasted message", async () => {
    await renderScreen();
    await fireEvent.changeText(linkField(), message);

    await fireEvent.press(continueButton());

    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: "/join",
      params: { token: "t0k3n" },
    });
  });

  test("says when the text has no invite link, and can't continue", async () => {
    await renderScreen();

    await fireEvent.changeText(linkField(), "See you");

    expect(screen.getByText("No invite link found.")).toBeOnTheScreen();
    expect(continueButton()).toBeDisabled();

    await fireEvent.changeText(linkField(), message);

    expect(screen.queryByText("No invite link found.")).toBeNull();
    expect(continueButton()).toBeEnabled();
  });

  test.each(["", "  "])(
    "can't continue without any text, but shows no error (%j)",
    async (text) => {
      await renderScreen();

      await fireEvent.changeText(linkField(), text);

      expect(continueButton()).toBeDisabled();
      expect(screen.queryByText("No invite link found.")).toBeNull();
    },
  );

  test("can clear the text, and the error with it", async () => {
    await renderScreen();
    expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
    await fireEvent.changeText(linkField(), "See you");

    await fireEvent.press(screen.getByRole("button", { name: "Clear" }));

    expect(linkField()).toHaveDisplayValue("");
    expect(screen.queryByText("No invite link found.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
  });

  describe("pasting from the clipboard", () => {
    test("replaces the text with the copied message, but doesn't open the invite", async () => {
      jest.mocked(getStringAsync).mockResolvedValue(message);
      await renderScreen();
      await fireEvent.changeText(linkField(), "See you");

      await fireEvent.press(pasteButton());

      expect(await screen.findByDisplayValue(message)).toBeOnTheScreen();
      expect(screen.queryByText("No invite link found.")).toBeNull();
      expect(continueButton()).toBeEnabled();
      expect(mockRouter.push).not.toHaveBeenCalled();
    });

    test("doesn't read the clipboard before the button is pressed", async () => {
      await renderScreen();

      expect(getStringAsync).not.toHaveBeenCalled();
    });

    test("says when the copied text has no invite link", async () => {
      jest.mocked(getStringAsync).mockResolvedValue("See you");
      await renderScreen();

      await fireEvent.press(pasteButton());

      expect(
        await screen.findByText("No invite link found."),
      ).toBeOnTheScreen();
      expect(linkField()).toHaveDisplayValue("See you");
    });

    test.each([
      ["is empty", () => Promise.resolve("")],
      ["can't be read", () => Promise.reject(new Error("denied"))],
    ])("keeps the text when the clipboard %s", async (_, read) => {
      jest.mocked(getStringAsync).mockImplementation(read);
      await renderScreen();
      await fireEvent.changeText(linkField(), message);

      await fireEvent.press(pasteButton());
      await act(async () => {});

      expect(linkField()).toHaveDisplayValue(message);
    });
  });
});
