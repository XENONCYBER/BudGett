package com.budgett.app.ui.auth

import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.credentials.*
import androidx.credentials.exceptions.*
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import kotlinx.coroutines.launch

@Composable
internal fun GoogleSignInButton(enabled: Boolean, onToken: (String) -> Unit) {
    val activity = LocalActivity.current ?: return
    val scope = rememberCoroutineScope()
    var choosing by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }
    OutlinedButton(enabled = enabled && !choosing, modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp),
        onClick = {
            if (choosing) return@OutlinedButton
            message = null
            val webId = activity.resources.getIdentifier("default_web_client_id", "string", activity.packageName)
            if (webId == 0) {
                message = "Google sign-in needs the Android Firebase configuration for this build."
                return@OutlinedButton
            }
            choosing = true
            scope.launch {
                try {
                    val option = GetSignInWithGoogleOption.Builder(activity.getString(webId)).build()
                    val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
                    val credential = CredentialManager.create(activity).getCredential(activity, request).credential
                    if (credential is CustomCredential && credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                        onToken(GoogleIdTokenCredential.createFrom(credential.data).idToken)
                    } else message = "Google returned an unsupported credential."
                } catch (_: GetCredentialCancellationException) {
                    // The user dismissed the picker.
                } catch (_: NoCredentialException) {
                    message = "Add a Google account on this device and try again."
                } catch (e: kotlinx.coroutines.CancellationException) {
                    throw e
                } catch (_: Exception) {
                    message = "Google sign-in could not start. Check your connection and try again."
                } finally {
                    choosing = false
                }
            }
        }) { Text(if (choosing) "Choosing account…" else "Continue with Google") }
    message?.let { Text(it, color = MaterialTheme.colorScheme.error) }
}
