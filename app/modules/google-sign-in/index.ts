import { requireNativeModule } from "expo";

// The Kotlin module in android/. Each sign-in resolves with a Google ID token
// whose `nonce` claim is the given nonce, and rejects with an error whose
// `code` signInErrorCode() reads.
type GoogleSignInModule = {
  // The bottom sheet, for when the sign-in screen opens. A returning user is
  // signed in without a tap.
  signInAutomatically(webClientId: string, nonce: string): Promise<string>;
  // The account picker, for the "Sign in with Google" button.
  signInWithButton(webClientId: string, nonce: string): Promise<string>;
  // Stops the sheet from auto-selecting the last account. Call on sign-out.
  signOut(): Promise<void>;
};

export default requireNativeModule<GoogleSignInModule>("GoogleSignIn");
