import { fireEvent, screen } from "@testing-library/react-native";
import { getStringAsync } from "expo-clipboard";

import { JoinWithInviteScreen } from "@/features/families/join-with-invite-screen";
import { userFixture } from "@/testing/fixtures";
import { mockApi } from "@/testing/mock-api";
import type * as MockRouter from "@/testing/mock-router";
import { mockRouter } from "@/testing/mock-router";
import { press, renderScreen } from "@/testing/render-screen";

jest.mock("@/api/client");
jest.mock("expo-router", () =>
  jest
    .requireActual<typeof MockRouter>("@/testing/mock-router")
    .mockExpoRouter(),
);
jest.mock("@/features/session/session-provider", () => ({
  useSession: () => ({ status: "signedIn", signOut: jest.fn() }),
}));
jest.mock("expo-clipboard", () => ({ getStringAsync: jest.fn() }));

beforeEach(() => {
  mockApi({ "GET /me": () => ({ user: userFixture() }) });
});

const message = "Join us!\nlifeapp://join?token=t0k3n\nSee you";

const linkField = () => screen.getByLabelText("Invite link");
const continueButton = () => screen.getByRole("button", { name: "Continue" });

const renderJoinWithInvite = () => renderScreen(<JoinWithInviteScreen />);

describe("JoinWithInviteScreen", () => {
  test("opens the invite in a pasted message", async () => {
    await renderJoinWithInvite();
    await fireEvent.changeText(linkField(), message);

    await press("Continue");

    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: "/join",
      params: { token: "t0k3n" },
    });
  });

  test("says when the text has no invite link, and can't continue", async () => {
    await renderJoinWithInvite();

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
      await renderJoinWithInvite();

      await fireEvent.changeText(linkField(), text);

      expect(continueButton()).toBeDisabled();
      expect(screen.queryByText("No invite link found.")).toBeNull();
    },
  );

  test("can clear the text, and the error with it", async () => {
    await renderJoinWithInvite();
    expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
    await fireEvent.changeText(linkField(), "See you");

    await press("Clear");

    expect(linkField()).toHaveDisplayValue("");
    expect(screen.queryByText("No invite link found.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
  });

  describe("pasting from the clipboard", () => {
    test("replaces the text with the copied message, but doesn't open the invite", async () => {
      jest.mocked(getStringAsync).mockResolvedValue(message);
      await renderJoinWithInvite();
      await fireEvent.changeText(linkField(), "See you");

      await press("Paste from clipboard");

      expect(await screen.findByDisplayValue(message)).toBeOnTheScreen();
      expect(screen.queryByText("No invite link found.")).toBeNull();
      expect(continueButton()).toBeEnabled();
      expect(mockRouter.push).not.toHaveBeenCalled();
    });

    test("doesn't read the clipboard before the button is pressed", async () => {
      await renderJoinWithInvite();

      expect(getStringAsync).not.toHaveBeenCalled();
    });

    test("says when the copied text has no invite link", async () => {
      jest.mocked(getStringAsync).mockResolvedValue("See you");
      await renderJoinWithInvite();

      await press("Paste from clipboard");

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
      await renderJoinWithInvite();
      await fireEvent.changeText(linkField(), message);

      await press("Paste from clipboard");

      expect(getStringAsync).toHaveBeenCalledTimes(1);
      expect(linkField()).toHaveDisplayValue(message);
    });
  });
});
