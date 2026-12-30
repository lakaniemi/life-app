import { useRef, useState } from "react";

import { errorMessage } from "@/api/error-message";
import { NetworkError } from "@/api/errors";
import { loginWithGoogle, requestNonce } from "@/features/session/api";
import { useSession } from "@/features/session/session-provider";
import { i18n } from "@/i18n/i18n";
import { googleWebClientId } from "@/lib/config";
import GoogleSignIn from "@/modules/google-sign-in";
import { signInErrorCode } from "@/modules/google-sign-in/error-code";

type Mode = "automatic" | "button";

type AttemptState =
  | { status: "idle" }
  | { status: "pending"; isGoogleOpen: boolean }
  | { status: "failed"; message: string };

// The automatic sheet is an offer, and the button stays as the fallback, so
// it fails silently where the user did nothing wrong: no Google account to
// offer, or no connection. Google also reports a sheet it rate-limits after a
// few dismissals as cancelled.

const apiFailure = (mode: Mode, error: unknown) =>
  mode === "automatic" && error instanceof NetworkError
    ? undefined
    : errorMessage(error);

const googleFailure = (mode: Mode, error: unknown) => {
  const code = signInErrorCode(error);
  const silent =
    code === "cancelled" || (mode === "automatic" && code === "no_credential");
  return silent ? undefined : i18n.t("signIn.failed");
};

// Nonce → Google → API → stored session. Each attempt needs a fresh nonce,
// because the API consumes it. Resolves with the message to show, if any. Each
// step's errors are caught at its own call, so an API error's code is never
// read as a Google one.
const runSignIn = async (
  mode: Mode,
  signIn: (token: string) => Promise<void>,
  onGoogleOpen: (isOpen: boolean) => void,
): Promise<string | undefined> => {
  let nonce: string;
  try {
    nonce = await requestNonce();
  } catch (error) {
    return apiFailure(mode, error);
  }

  let idToken: string;
  onGoogleOpen(true);
  try {
    idToken =
      mode === "automatic"
        ? await GoogleSignIn.signInAutomatically(googleWebClientId, nonce)
        : await GoogleSignIn.signInWithButton(googleWebClientId, nonce);
  } catch (error) {
    return googleFailure(mode, error);
  } finally {
    onGoogleOpen(false);
  }

  let token: string;
  try {
    ({ token } = await loginWithGoogle(idToken));
  } catch (error) {
    return apiFailure(mode, error);
  }

  try {
    await signIn(token);
  } catch {
    return i18n.t("signIn.saveFailed");
  }
  return undefined;
};

export const useGoogleSignIn = () => {
  const { signIn } = useSession();
  // A ref as well as state: a second press can arrive before the re-render
  // that disables the button, and Credential Manager would run both.
  const pending = useRef(false);
  const [state, setState] = useState<AttemptState>({ status: "idle" });

  const attempt = async (mode: Mode) => {
    if (pending.current) {
      return;
    }
    pending.current = true;
    setState({ status: "pending", isGoogleOpen: false });

    const failureMessage = await runSignIn(mode, signIn, (isGoogleOpen) => {
      setState({ status: "pending", isGoogleOpen });
    });

    pending.current = false;
    setState(
      failureMessage === undefined
        ? { status: "idle" }
        : { status: "failed", message: failureMessage },
    );
  };

  return {
    isPending: state.status === "pending",
    // Google's sheet and account picker show their own progress, over the
    // screen.
    isGoogleOpen: state.status === "pending" && state.isGoogleOpen,
    error: state.status === "failed" ? state.message : undefined,
    signInAutomatically: () => attempt("automatic"),
    signInWithButton: () => attempt("button"),
  };
};
