package expo.modules.googlesignin

import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialOption
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.ClearCredentialException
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

// Sign in with Google through Jetpack Credential Manager. What each function
// does for its caller is described in the module's index.ts; this file covers
// how.
class GoogleSignInModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("GoogleSignIn")

    // Google's recommended order: accounts that already signed in to this app,
    // with auto-select, then any account on the device. Both attempts share
    // the nonce, since at most one returns a token.
    AsyncFunction("signInAutomatically") Coroutine { webClientId: String, nonce: String ->
      withCodedErrors {
        try {
          idToken(googleIdOption(webClientId, nonce, authorizedAccountsOnly = true))
        } catch (e: NoCredentialException) {
          idToken(googleIdOption(webClientId, nonce, authorizedAccountsOnly = false))
        }
      }
    }

    AsyncFunction("signInWithButton") Coroutine { webClientId: String, nonce: String ->
      withCodedErrors {
        idToken(GetSignInWithGoogleOption.Builder(webClientId).setNonce(nonce).build())
      }
    }

    // Shows no UI, so it takes the app's context rather than an Activity: the
    // sign-out cleanup also runs on a 401, which can arrive in the background.
    AsyncFunction("signOut") Coroutine { ->
      withCodedErrors {
        val context = appContext.reactContext
          ?: throw CodedException("failed", "The app isn't running", null)
        CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest())
      }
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
    val activity = appContext.currentActivity
      ?: throw CodedException("failed", "Sign-in needs an app in the foreground", null)
    val credential = CredentialManager.create(activity).getCredential(activity, request).credential
    if (credential !is CustomCredential ||
      credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
    ) {
      throw CodedException("failed", "Unexpected credential type ${credential.type}", null)
    }
    return GoogleIdTokenCredential.createFrom(credential.data).idToken
  }

  // Turns Credential Manager's exceptions into the codes JS switches on, in one
  // place, so that the code above can still catch the original exceptions.
  private inline fun <T> withCodedErrors(block: () -> T): T =
    try {
      block()
    } catch (e: GetCredentialCancellationException) {
      throw CodedException("cancelled", "The user cancelled sign-in", e)
    } catch (e: NoCredentialException) {
      throw CodedException("no_credential", "No Google account to sign in with", e)
    } catch (e: GetCredentialException) {
      throw CodedException("failed", e.message, e)
    } catch (e: ClearCredentialException) {
      throw CodedException("failed", e.message, e)
    } catch (e: GoogleIdTokenParsingException) {
      throw CodedException("failed", "Invalid Google ID token response", e)
    }
}
