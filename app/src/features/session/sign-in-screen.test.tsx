import { fireEvent, render, screen } from "@testing-library/react-native";

import { SignInScreen } from "@/features/session/sign-in-screen";
import { useGoogleSignIn } from "@/features/session/use-google-sign-in";

jest.mock("@/features/session/use-google-sign-in", () => ({
  useGoogleSignIn: jest.fn(),
}));

const signInAutomatically = jest.fn();
const signInWithButton = jest.fn();

const mockSignInState = (state: {
  isPending?: boolean;
  isGoogleOpen?: boolean;
  error?: string | null;
}) =>
  jest.mocked(useGoogleSignIn).mockReturnValue({
    isPending: false,
    isGoogleOpen: false,
    error: null,
    signInAutomatically,
    signInWithButton,
    ...state,
  });

beforeEach(() => mockSignInState({}));

afterEach(() => jest.clearAllMocks());

const button = () => screen.getByRole("button", { name: "Sign in with Google" });

describe("SignInScreen", () => {
  test("offers the automatic sheet once when it opens", async () => {
    const { rerender } = await render(<SignInScreen />);
    await rerender(<SignInScreen />);

    expect(signInAutomatically).toHaveBeenCalledTimes(1);
  });

  test("signs in with the button", async () => {
    await render(<SignInScreen />);

    fireEvent.press(button());

    expect(signInWithButton).toHaveBeenCalled();
  });

  test("disables the button and shows progress while signing in", async () => {
    mockSignInState({ isPending: true });
    await render(<SignInScreen />);

    expect(button()).toBeDisabled();
    expect(screen.getByLabelText("Loading")).toBeOnTheScreen();
  });

  test("leaves the progress to Google while its sheet is open", async () => {
    mockSignInState({ isPending: true, isGoogleOpen: true });
    await render(<SignInScreen />);

    expect(button()).toBeDisabled();
    expect(screen.queryByLabelText("Loading")).toBeNull();
  });

  test("shows the error", async () => {
    mockSignInState({ error: "Couldn't sign in with Google. Try again." });
    await render(<SignInScreen />);

    expect(
      screen.getByText("Couldn't sign in with Google. Try again."),
    ).toBeOnTheScreen();
    expect(button()).toBeEnabled();
  });
});
