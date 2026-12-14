import { requireNativeModule } from "expo";

// The Kotlin module in android/. Every function rejects with an error whose
// `code` signInErrorCode() reads: "cancelled", "no_credential" or "failed".
type GoogleSignInModule = {
  // The bottom sheet, for when the sign-in screen opens. A returning user is
  // signed in without a tap. Resolves with a Google ID token whose `nonce`
  // claim is `nonce`.
  signInAutomatically(webClientId: string, nonce: string): Promise<string>;
  // The full account picker, which also offers adding an account, for the
  // "Sign in with Google" button. Resolves like signInAutomatically.
  signInWithButton(webClientId: string, nonce: string): Promise<string>;
  // Forgets the last account, so the sheet doesn't auto-select it right after
  // the user signed out. Doesn't revoke the app's access to the account.
  signOut(): Promise<void>;
};

// Android only: the module isn't linked on iOS, and in Jest, where importing
// this throws, tests mock it.
export default requireNativeModule<GoogleSignInModule>("GoogleSignIn");
