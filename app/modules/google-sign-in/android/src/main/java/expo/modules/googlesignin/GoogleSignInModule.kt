package expo.modules.googlesignin

import android.app.Activity
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialOption
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Sign in with Google through Jetpack Credential Manager, returning the ID
// token for the API to verify. The nonce comes from the API (POST
// /auth/nonce) and ends up in the token's `nonce` claim. See docs/AUTH.md.
//
// Promises reject with the codes the JS side switches on: "cancelled",
// "no_credential" and "failed".
class GoogleSignInModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("GoogleSignIn")

    // The bottom sheet, meant to open by itself on the sign-in screen. Google's
    // order: accounts that already signed in to this app first, which a
    // returning user gets without a tap (auto-select), then any account on the
    // device. Both attempts share the nonce, since at most one returns a token.
    AsyncFunction("signInAutomatically") Coroutine { webClientId: String, nonce: String ->
      withCodedErrors {
        try {
          idToken(googleIdOption(webClientId, nonce, authorizedAccountsOnly = true))
        } catch (e: NoCredentialException) {
          idToken(googleIdOption(webClientId, nonce, authorizedAccountsOnly = false))
        }
      }
    }

    // The "Sign in with Google" button: the full account picker, which also
    // lets the user add an account.
    AsyncFunction("signInWithButton") Coroutine { webClientId: String, nonce: String ->
      withCodedErrors {
        idToken(GetSignInWithGoogleOption.Builder(webClientId).setNonce(nonce).build())
      }
    }

    // Forgets which account was used, so the sheet doesn't auto-select it
    // right after the user signed out. Doesn't revoke the app's access.
    AsyncFunction("signOut") Coroutine { ->
      credentialManager().clearCredentialState(ClearCredentialStateRequest())
    }
  }

  private fun googleIdOption(webClientId: String, nonce: String, authorizedAccountsOnly: Boolean) =
    GetGoogleIdOption.Builder()
      .setServerClientId(webClientId)
      .setNonce(nonce)
      .setFilterByAuthorizedAccounts(authorizedAccountsOnly)
      .setAutoSelectEnabled(authorizedAccountsOnly)
      .build()

  private suspend fun idToken(option: CredentialOption): String {
    val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
    // The system UI is launched from an Activity; with any other context
    // Credential Manager reports a developer error.
    val credential = credentialManager().getCredential(currentActivity(), request).credential
    if (credential !is CustomCredential ||
      credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
    ) {
      throw CodedException("failed", "Unexpected credential type ${credential.type}", null)
    }
    return GoogleIdTokenCredential.createFrom(credential.data).idToken
  }

  // Turns Credential Manager's exceptions into the codes JS switches on, in one
  // place, so that the code above can still catch the original exceptions.
  private inline fun withCodedErrors(block: () -> String): String =
    try {
      block()
    } catch (e: GetCredentialCancellationException) {
      throw CodedException("cancelled", "The user cancelled sign-in", e)
    } catch (e: NoCredentialException) {
      throw CodedException("no_credential", "No Google account to sign in with", e)
    } catch (e: GetCredentialException) {
      throw CodedException("failed", e.message, e)
    } catch (e: GoogleIdTokenParsingException) {
      throw CodedException("failed", "Invalid Google ID token response", e)
    }

  private fun credentialManager() = CredentialManager.create(currentActivity())

  private fun currentActivity(): Activity =
    appContext.currentActivity
      ?: throw CodedException("failed", "Sign-in needs an app in the foreground", null)
}
