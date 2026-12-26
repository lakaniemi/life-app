import { fireEvent, screen } from "@testing-library/react-native";

import { renderWithQueryClient } from "@/api/test-utils";
import { JoinWithInviteScreen } from "@/features/families/join-with-invite-screen";
import { TestPaperProvider } from "@/ui/test-utils";

const mockRouter = { push: jest.fn() };
jest.mock("expo-router", () => ({
  ...jest.requireActual("expo-router"),
  useRouter: () => mockRouter,
}));

afterEach(() => {
  mockRouter.push.mockReset();
});

const message = "Join us!\nlifeapp://join?token=t0k3n\nSee you";

const linkField = () => screen.getByLabelText("Invite link");
const continueButton = () => screen.getByRole("button", { name: "Continue" });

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

  test("says when the text has no invite link, until the text changes", async () => {
    await renderScreen();
    await fireEvent.changeText(linkField(), "See you");

    await fireEvent.press(continueButton());

    expect(
      screen.getByText("There's no invite link in this text."),
    ).toBeOnTheScreen();
    expect(mockRouter.push).not.toHaveBeenCalled();

    await fireEvent.changeText(linkField(), message);

    expect(
      screen.queryByText("There's no invite link in this text."),
    ).toBeNull();
  });

  test("can't continue without any text", async () => {
    await renderScreen();
    expect(continueButton()).toBeDisabled();

    await fireEvent.changeText(linkField(), "  ");

    expect(continueButton()).toBeDisabled();
  });
});
