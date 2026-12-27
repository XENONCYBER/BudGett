package com.budgett.app.session

import com.budgett.app.data.firebase.*
import com.budgett.app.domain.Money
import com.budgett.app.domain.UserProfile
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.test.*
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class SessionViewModelTest {
    private val dispatcher = StandardTestDispatcher()
    private val user = SessionUser("u1", "a@example.com")
    private val auth = object : SessionRepository {
        override val users = MutableStateFlow<SessionUser?>(null)
        override suspend fun signInWithGoogle(idToken: String) { users.value = user }
        override suspend fun signIn(email: String, password: String) { users.value = user }
        override suspend fun signUp(email: String, password: String) { users.value = user }
        override suspend fun resetPassword(email: String) {}
        override suspend fun signOut() { users.value = null }
        override suspend fun changePassword(current: String, next: String) {}
    }
    private val profiles = object : ProfileRepository {
        var failure = false
        var profile: UserProfile? = null
        override suspend fun getProfile(uid: String): UserProfile? {
            if (failure) error("offline")
            return profile
        }
        override suspend fun usernameAvailable(username: String) = true
        override suspend fun updateProfile(uid: String, username: String, displayName: String, avatarUrl: String?) {
            profile = profile?.copy(username = username, displayName = displayName, avatarUrl = avatarUrl ?: profile?.avatarUrl)
        }
        override suspend fun createProfile(user: SessionUser, username: String, displayName: String) {
            profile = UserProfile(user.uid, username, displayName, user.email.orEmpty(), null, null, null, Money(0), Money(0))
        }
    }

    @Before fun setup() { Dispatchers.setMain(dispatcher) }
    @After fun cleanup() { Dispatchers.resetMain() }

    @Test fun restoresMissingProfileAndSignsOut() = runTest(dispatcher) {
        auth.users.value = user
        val model = SessionViewModel(auth, profiles)
        testScheduler.runCurrent()
        assertTrue(model.state.value is SessionState.NeedsProfile)
        model.createProfile(" Alex_1 ", " Alex ")
        testScheduler.runCurrent()
        assertEquals("alex_1", (model.state.value as SessionState.Ready).profile.username)
        model.signOut()
        testScheduler.runCurrent()
        assertEquals(SessionState.SignedOut, model.state.value)
    }

    @Test fun googleSignInRoutesByExistingFirebaseProfile() = runTest(dispatcher) {
        val model = SessionViewModel(auth, profiles)
        testScheduler.runCurrent()
        model.signInWithGoogle("test-token")
        testScheduler.runCurrent()
        assertTrue(model.state.value is SessionState.NeedsProfile)
        model.createProfile("budget_user", "Budget User")
        testScheduler.runCurrent()
        model.signOut()
        testScheduler.runCurrent()
        model.signInWithGoogle("test-token")
        testScheduler.runCurrent()
        assertEquals("budget_user", (model.state.value as SessionState.Ready).profile.username)
    }

    @Test fun failureIsNotTreatedAsMissingProfile() = runTest(dispatcher) {
        profiles.failure = true
        auth.users.value = user
        val model = SessionViewModel(auth, profiles)
        testScheduler.runCurrent()
        assertTrue(model.state.value is SessionState.ProfileUnavailable)
        profiles.failure = false
        model.retry()
        testScheduler.runCurrent()
        assertTrue(model.state.value is SessionState.NeedsProfile)
    }

    @Test fun validatesInputs() {
        assertTrue(SessionValidation.validUsername(" Alex_1 "))
        assertFalse(SessionValidation.validUsername("ab"))
        assertFalse(SessionValidation.validUsername("a/b"))
        assertTrue(SessionValidation.validEmail("a@example.com"))
        assertFalse(SessionValidation.validEmail("not-an-email"))
    }
}
