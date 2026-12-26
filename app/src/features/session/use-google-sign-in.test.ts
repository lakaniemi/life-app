import { act, renderHook } from "@testing-library/react-native";

import { ApiError, NetworkError } from "@/api/errors";
import { loginWithGoogle, requestNonce } from "@/features/session/api";
import { useGoogleSignIn } from "@/features/session/use-google-sign-in";
import GoogleSignIn from "@/modules/google-sign-in";

jest.mock("@/modules/google-sign-in", () => ({
  __esModule: true,
  default: { signInAutomatically: jest.fn(), signInWithButton: jest.fn() },
}));
jest.mock("@/features/session/api", () => ({
  requestNonce: jest.fn(),
  loginWithGoogle: jest.fn(),
}));

const mockSignIn = jest.fn();
jest.mock("@/features/session/session-provider", () => ({
  useSession: () => ({ signIn: mockSignIn }),
}));

const nativeError = (code: string) => Object.assign(new Error(code), { code });

beforeEach(() => {
  jest.mocked(requestNonce).mockResolvedValue("nonce-1");
  jest.mocked(GoogleSignIn.signInAutomatically).mockResolvedValue("id-token");
  jest.mocked(GoogleSignIn.signInWithButton).mockResolvedValue("id-token");
  jest.mocked(loginWithGoogle).mockResolvedValue({
    token: "session-token",
    user: { id: "u1", name: "Ada" },
  });
  mockSignIn.mockResolvedValue(undefined);
});

afterEach(() => jest.clearAllMocks());

describe("useGoogleSignIn", () => {
  test("signs in with a fresh nonce, Google's ID token and the API's session token", async () => {
    const { result } = await renderHook(() => useGoogleSignIn());

    await act(() => result.current.signInWithButton());

    expect(GoogleSignIn.signInWithButton).toHaveBeenCalledWith(
      "test-web-client.apps.googleusercontent.com",
      "nonce-1",
    );
    expect(loginWithGoogle).toHaveBeenCalledWith("id-token");
    expect(mockSignIn).toHaveBeenCalledWith("session-token");
    expect(result.current.error).toBeUndefined();
    expect(result.current.isPending).toBe(false);
  });

  test("uses the automatic sheet for an automatic attempt", async () => {
    const { result } = await renderHook(() => useGoogleSignIn());

    await act(() => result.current.signInAutomatically());

    expect(GoogleSignIn.signInAutomatically).toHaveBeenCalled();
    expect(GoogleSignIn.signInWithButton).not.toHaveBeenCalled();
    expect(mockSignIn).toHaveBeenCalledWith("session-token");
  });

  test("says when Google's UI is open, and when the app is waiting", async () => {
    let finishGoogle: (idToken: string) => void = () => undefined;
    jest
      .mocked(GoogleSignIn.signInWithButton)
      .mockReturnValueOnce(new Promise((resolve) => (finishGoogle = resolve)));
    let finishLogin: () => void = () => undefined;
    jest.mocked(loginWithGoogle).mockReturnValueOnce(
      new Promise((resolve) => {
        finishLogin = () =>
          resolve({ token: "session-token", user: { id: "u1", name: "Ada" } });
      }),
    );
    const { result } = await renderHook(() => useGoogleSignIn());

    let attempt: Promise<void> = Promise.resolve();
    await act(async () => {
      attempt = result.current.signInWithButton();
    });
    expect(result.current).toMatchObject({
      isPending: true,
      isGoogleOpen: true,
    });

    await act(async () => finishGoogle("id-token"));
    expect(result.current).toMatchObject({
      isPending: true,
      isGoogleOpen: false,
    });

    await act(async () => {
      finishLogin();
      await attempt;
    });
    expect(result.current).toMatchObject({
      isPending: false,
      isGoogleOpen: false,
    });
  });

  test("ignores a second attempt while one is pending", async () => {
    let finishGoogle: (idToken: string) => void = () => undefined;
    jest
      .mocked(GoogleSignIn.signInAutomatically)
      .mockReturnValueOnce(new Promise((resolve) => (finishGoogle = resolve)));
    const { result } = await renderHook(() => useGoogleSignIn());

    let automatic: Promise<void> = Promise.resolve();
    await act(async () => {
      automatic = result.current.signInAutomatically();
    });
    expect(result.current.isPending).toBe(true);
    await act(() => result.current.signInWithButton());

    expect(GoogleSignIn.signInWithButton).not.toHaveBeenCalled();
    await act(async () => {
      finishGoogle("id-token");
      await automatic;
    });
    expect(requestNonce).toHaveBeenCalledTimes(1);
    expect(result.current.isPending).toBe(false);
  });

  describe("when the button attempt fails", () => {
    test("stays silent when the user cancels", async () => {
      jest
        .mocked(GoogleSignIn.signInWithButton)
        .mockRejectedValue(nativeError("cancelled"));
      const { result } = await renderHook(() => useGoogleSignIn());

      await act(() => result.current.signInWithButton());

      expect(result.current.error).toBeUndefined();
      expect(mockSignIn).not.toHaveBeenCalled();
    });

    test("shows a Google failure", async () => {
      jest
        .mocked(GoogleSignIn.signInWithButton)
        .mockRejectedValue(nativeError("failed"));
      const { result } = await renderHook(() => useGoogleSignIn());

      await act(() => result.current.signInWithButton());

      expect(result.current.error).toBe(
        "Couldn't sign in with Google. Try again.",
      );
    });

    test("shows a lost connection", async () => {
      jest
        .mocked(requestNonce)
        .mockRejectedValue(new NetworkError("Network request failed"));
      const { result } = await renderHook(() => useGoogleSignIn());

      await act(() => result.current.signInWithButton());

      expect(result.current.error).toBe(
        "Couldn't connect. Check your connection and try again.",
      );
    });

    test("shows the API's error by its code, not as a Google code", async () => {
      jest
        .mocked(loginWithGoogle)
        .mockRejectedValue(new ApiError(401, "cancelled", "invalid token"));
      const { result } = await renderHook(() => useGoogleSignIn());

      await act(() => result.current.signInWithButton());

      expect(result.current.error).toBe("Something went wrong.");
    });

    test("says so when the session can't be stored", async () => {
      mockSignIn.mockRejectedValue(new Error("keystore unavailable"));
      const { result } = await renderHook(() => useGoogleSignIn());

      await act(() => result.current.signInWithButton());

      expect(result.current.error).toBe(
        "Signed in, but couldn't save it on this device. Try again.",
      );
    });

    test("clears the message when the next attempt starts", async () => {
      jest
        .mocked(GoogleSignIn.signInWithButton)
        .mockRejectedValueOnce(nativeError("failed"));
      const { result } = await renderHook(() => useGoogleSignIn());
      await act(() => result.current.signInWithButton());

      await act(() => result.current.signInWithButton());

      expect(result.current.error).toBeUndefined();
    });
  });

  describe("when the automatic attempt fails", () => {
    test.each([
      ["no Google account", nativeError("no_credential")],
      ["a cancelled or rate-limited sheet", nativeError("cancelled")],
    ])("stays silent for %s", async (_, error) => {
      jest.mocked(GoogleSignIn.signInAutomatically).mockRejectedValue(error);
      const { result } = await renderHook(() => useGoogleSignIn());

      await act(() => result.current.signInAutomatically());

      expect(result.current.error).toBeUndefined();
    });

    test("stays silent without a connection", async () => {
      jest
        .mocked(requestNonce)
        .mockRejectedValue(new NetworkError("Network request failed"));
      const { result } = await renderHook(() => useGoogleSignIn());

      await act(() => result.current.signInAutomatically());

      expect(result.current.error).toBeUndefined();
    });

    test("shows a failure after the user picked an account", async () => {
      jest
        .mocked(loginWithGoogle)
        .mockRejectedValue(new ApiError(500, "internal", "boom"));
      const { result } = await renderHook(() => useGoogleSignIn());

      await act(() => result.current.signInAutomatically());

      expect(result.current.error).toBe(
        "The server had a problem. Try again in a moment.",
      );
    });
  });
});
