package com.budgett.app.session

import android.content.Context
import android.net.Uri
import com.google.firebase.storage.FirebaseStorage
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.budgett.app.data.firebase.*
import com.budgett.app.domain.UserProfile
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch

sealed interface SessionState {
    data object Restoring : SessionState
    data object NotConfigured : SessionState
    data object SignedOut : SessionState
    data class NeedsProfile(val user: SessionUser) : SessionState
    data class Ready(val user: SessionUser, val profile: UserProfile) : SessionState
    data class ProfileUnavailable(val user: SessionUser, val message: String) : SessionState
}

object SessionValidation {
    private val usernamePattern = Regex("[a-z0-9_]{3,20}")
    fun username(value: String) = value.trim().lowercase(java.util.Locale.ROOT)
    fun validUsername(value: String) = usernamePattern.matches(username(value))
    fun validEmail(value: String) = Regex("[^\\s@]+@[^\\s@]+\\.[^\\s@]+").matches(value.trim())
}

data class SessionAction(val busy: Boolean = false, val error: String? = null, val message: String? = null)

class SessionViewModel(
    private val session: SessionRepository?,
    private val profiles: ProfileRepository?,
) : ViewModel() {
    private val mutableState = MutableStateFlow<SessionState>(SessionState.Restoring)
    val state: StateFlow<SessionState> = mutableState.asStateFlow()
    private val mutableAction = MutableStateFlow(SessionAction())
    val action: StateFlow<SessionAction> = mutableAction.asStateFlow()
    private val retryVersion = MutableStateFlow(0)

    init {
        if (session == null || profiles == null) mutableState.value = SessionState.NotConfigured
        else viewModelScope.launch {
            combine(session.users, retryVersion) { user, _ -> user }.collectLatest { user ->
                if (user == null) {
                    mutableState.value = SessionState.SignedOut
                } else {
                    mutableState.value = SessionState.Restoring
                    try {
                        val profile = withTimeout(15_000) { profiles.getProfile(user.uid) }
                        mutableState.value = if (profile == null) SessionState.NeedsProfile(user)
                            else SessionState.Ready(user, profile)
                    } catch (e: TimeoutCancellationException) {
                        mutableState.value = SessionState.ProfileUnavailable(user, "Profile could not be loaded. Check your connection and retry.")
                    } catch (e: CancellationException) { throw e }
                    catch (e: Exception) {
                        mutableState.value = SessionState.ProfileUnavailable(user, "Profile could not be loaded. Check your connection and retry.")
                    }
                }
            }
        }
    }

    fun clearAction() { if (!mutableAction.value.busy) mutableAction.value = SessionAction() }
    fun retry() { retryVersion.value += 1 }
    private fun action(block: suspend () -> String?) {
        if (mutableAction.value.busy) return
        mutableAction.value = SessionAction(busy = true)
        viewModelScope.launch {
            try { mutableAction.value = SessionAction(message = withTimeout(45_000) { block() }) }
            catch (e: TimeoutCancellationException) {
                mutableAction.value = SessionAction(error = "This is taking longer than expected. Check your connection and refresh before retrying.")
            }
            catch (e: CancellationException) { throw e }
            catch (e: Exception) { mutableAction.value = SessionAction(error = e.localizedMessage ?: "Something went wrong. Please retry.") }
        }
    }
    fun signIn(email: String, password: String) = action {
        require(SessionValidation.validEmail(email)) { "Enter a valid email address." }
        require(password.isNotEmpty()) { "Enter your password." }
        requireNotNull(session).signIn(email.trim(), password)
        null
    }
    fun signInWithGoogle(idToken: String) = action {
        try {
            requireNotNull(session).signInWithGoogle(idToken)
        } catch (_: com.google.firebase.auth.FirebaseAuthUserCollisionException) {
            error("This email uses another sign-in method. Use your original method to access Budgett.")
        }
        null
    }
    fun signUp(email: String, password: String, confirmation: String) = action {
        require(SessionValidation.validEmail(email)) { "Enter a valid email address." }
        require(password.length >= 6) { "Use at least 6 characters for your password." }
        require(password == confirmation) { "Passwords do not match." }
        requireNotNull(session).signUp(email.trim(), password)
        null
    }
    fun resetPassword(email: String) = action {
        require(SessionValidation.validEmail(email)) { "Enter a valid email address." }
        requireNotNull(session).resetPassword(email.trim())
        "If the address is registered, a reset email has been sent."
    }
    fun checkUsername(username: String) = action {
        require(SessionValidation.validUsername(username)) { "Use 3–20 letters, numbers or underscores." }
        require(requireNotNull(profiles).usernameAvailable(SessionValidation.username(username))) { "Username is already taken." }
        "Username is available."
    }
    fun createProfile(username: String, displayName: String) = action {
        val user = (state.value as? SessionState.NeedsProfile)?.user ?: error("Session changed. Please retry.")
        require(SessionValidation.validUsername(username)) { "Use 3–20 letters, numbers or underscores." }
        require(displayName.trim().length >= 2) { "Enter a display name of at least 2 characters." }
        requireNotNull(profiles).createProfile(user, SessionValidation.username(username), displayName.trim())
        retry()
        null
    }
    fun saveProfile(username: String, displayName: String, photo: Uri?, context: Context) = action {
        val ready = state.value as? SessionState.Ready ?: error("Session changed.")
        val normalized = SessionValidation.username(username)
        require(SessionValidation.validUsername(normalized)) { "Use 3–20 letters, numbers or underscores." }
        require(displayName.trim().length >= 2) { "Enter a display name of at least 2 characters." }
        val repo = requireNotNull(profiles)
        if (normalized != ready.profile.username)
            require(repo.usernameAvailable(normalized)) { "Username is already taken." }
        val url = photo?.let { uploadAvatar(context, ready.user.uid, it) }
        repo.updateProfile(ready.user.uid, normalized, displayName.trim(), url)
        mutableState.value = ready.copy(profile = ready.profile.copy(username = normalized,
            displayName = displayName.trim(), avatarUrl = url ?: ready.profile.avatarUrl))
        "Profile updated."
    }
    suspend fun checkAvailable(username: String): Boolean? {
        return try { requireNotNull(profiles).usernameAvailable(SessionValidation.username(username)) }
        catch (e: CancellationException) { throw e }
        catch (_: Exception) { null }
    }
    fun changePassword(current: String, next: String, confirm: String) = action {
        require(current.isNotEmpty() && next.length >= 6) { "Enter your current password and a new password of at least 6 characters." }
        require(next == confirm) { "Passwords do not match." }
        requireNotNull(session).changePassword(current, next)
        "Password updated."
    }
    suspend fun counts(uid: String): Triple<Long, Long, Long> =
        (profiles as? FirestoreProfileRepository ?: error("Profile unavailable.")).counts(uid)

    fun signOut() = action { requireNotNull(session).signOut(); null }

    class Factory(private val context: Context) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            val configured = FirebaseApp.getApps(context).isNotEmpty()
            return (if (configured) SessionViewModel(
                FirebaseSessionRepository(FirebaseAuth.getInstance(), context.applicationContext),
                FirestoreProfileRepository(FirebaseFirestore.getInstance())
            ) else SessionViewModel(null, null)) as T
        }
    }
}
