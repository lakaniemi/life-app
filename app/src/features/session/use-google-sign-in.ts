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
type Step = "api" | "google" | "save";

// The automatic sheet is an offer, and the button stays as the fallback, so
// it fails silently where the user did nothing wrong: no Google account to
// offer, or no connection. Google also reports a sheet it rate-limits after a
// few dismissals as cancelled.
const failureMessage = (
  step: Step,
  mode: Mode,
  error: unknown,
): string | null => {
  switch (step) {
    case "api":
      if (mode === "automatic" && error instanceof NetworkError) {
        return null;
      }
      return errorMessage(error);
    case "google": {
      const code = signInErrorCode(error);
      if (
        code === "cancelled" ||
        (mode === "automatic" && code === "no_credential")
      ) {
        return null;
      }
      return i18n.t("signIn.failed");
    }
    case "save":
      return i18n.t("signIn.saveFailed");
  }
};

// Nonce → Google → API → stored session. Each attempt needs a fresh nonce,
// because the API consumes it.
export const useGoogleSignIn = () => {
  const { signIn } = useSession();
  // A ref as well as state: a second press can arrive before the re-render
  // that disables the button, and Credential Manager would run both.
  const pending = useRef(false);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const attempt = async (mode: Mode) => {
    if (pending.current) {
      return;
    }
    pending.current = true;
    setIsPending(true);
    setError(null);

    let step: Step = "api";
    try {
      const nonce = await requestNonce();
      step = "google";
      const idToken =
        mode === "automatic"
          ? await GoogleSignIn.signInAutomatically(googleWebClientId, nonce)
          : await GoogleSignIn.signInWithButton(googleWebClientId, nonce);
      step = "api";
      const { token } = await loginWithGoogle(idToken);
      step = "save";
      await signIn(token);
    } catch (failure) {
      setError(failureMessage(step, mode, failure));
    } finally {
      pending.current = false;
      setIsPending(false);
    }
  };

  return {
    isPending,
    error,
    signInAutomatically: () => attempt("automatic"),
    signInWithButton: () => attempt("button"),
  };
};
