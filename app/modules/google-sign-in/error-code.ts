// Why a sign-in failed, as far as the UI cares: the user backed out, the
// device has no Google account to offer, or anything else.
export type SignInErrorCode = "cancelled" | "no_credential" | "failed";

// Reads the code the Kotlin module rejects with. Anything else, such as Expo's
// own ERR_* codes for an unexpected native exception, counts as "failed".
export const signInErrorCode = (error: unknown): SignInErrorCode => {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? error.code
      : undefined;
  return code === "cancelled" || code === "no_credential" ? code : "failed";
};
