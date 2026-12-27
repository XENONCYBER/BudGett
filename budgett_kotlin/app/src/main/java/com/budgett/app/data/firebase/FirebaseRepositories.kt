package com.budgett.app.data.firebase

import android.net.Uri
import com.budgett.app.domain.UserProfile
import com.google.firebase.auth.EmailAuthProvider
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.AggregateSource
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Source
import com.google.firebase.storage.FirebaseStorage
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import java.time.Instant

data class SessionUser(val uid: String, val email: String?, val hasPassword: Boolean = true)

interface SessionRepository {
    suspend fun signInWithGoogle(idToken: String)
    val users: Flow<SessionUser?>
    suspend fun signIn(email: String, password: String)
    suspend fun signUp(email: String, password: String)
    suspend fun resetPassword(email: String)
    suspend fun signOut()
    suspend fun changePassword(current: String, next: String)
}

class FirebaseSessionRepository(private val auth: FirebaseAuth, private val context: android.content.Context) : SessionRepository {
    override val users: Flow<SessionUser?> = callbackFlow {
        val listener = FirebaseAuth.AuthStateListener { instance ->
            val user = instance.currentUser
            trySend(user?.let { SessionUser(it.uid, it.email, it.providerData.any { provider -> provider.providerId == "password" }) })
        }
        auth.addAuthStateListener(listener)
        awaitClose { auth.removeAuthStateListener(listener) }
    }
    override suspend fun signIn(email: String, password: String) {
        auth.signInWithEmailAndPassword(email, password).await()
    }
    override suspend fun signUp(email: String, password: String) {
        auth.createUserWithEmailAndPassword(email, password).await()
    }
    override suspend fun resetPassword(email: String) { auth.sendPasswordResetEmail(email).await() }
    override suspend fun signInWithGoogle(idToken: String) {
        val credential = com.google.firebase.auth.GoogleAuthProvider.getCredential(idToken, null)
        auth.signInWithCredential(credential).await()
    }
    override suspend fun signOut() {
        auth.signOut()
        try {
            androidx.credentials.CredentialManager.create(context).clearCredentialState(
                androidx.credentials.ClearCredentialStateRequest())
        } catch (_: androidx.credentials.exceptions.ClearCredentialException) {
            // Firebase has already signed out. The next Google login uses an explicit account picker.
        }
    }
    override suspend fun changePassword(current: String, next: String) {
        val user = requireNotNull(auth.currentUser) { "Sign in again to continue." }
        val email = requireNotNull(user.email) { "Email is unavailable." }
        user.reauthenticate(EmailAuthProvider.getCredential(email, current)).await()
        user.updatePassword(next).await()
    }
}

interface ProfileRepository {
    /** A null result means the server confirmed the profile is absent. */
    suspend fun getProfile(uid: String): UserProfile?
    suspend fun usernameAvailable(username: String): Boolean
    suspend fun updateProfile(uid: String, username: String, displayName: String, avatarUrl: String?)
    suspend fun createProfile(user: SessionUser, username: String, displayName: String)
}

class FirestoreProfileRepository(private val db: FirebaseFirestore) : ProfileRepository {
    override suspend fun getProfile(uid: String): UserProfile? {
        val ref = db.collection("users").document(uid)
        // Cached existing profiles can restore the session. A cached absence is inconclusive.
        val snapshot = try {
            ref.get().await()
        } catch (e: Exception) { throw e }
        if (snapshot.exists()) return LegacyMappers.profile(snapshot.id, snapshot.data.orEmpty())
        val server = if (snapshot.metadata.isFromCache) ref.get(Source.SERVER).await() else snapshot
        return if (server.exists()) LegacyMappers.profile(server.id, server.data.orEmpty()) else null
    }

    override suspend fun usernameAvailable(username: String): Boolean =
        !db.collection("usernames").document(username).get(Source.SERVER).await().exists()

    override suspend fun updateProfile(uid: String, username: String, displayName: String, avatarUrl: String?) {
        val profileRef = db.collection("users").document(uid)
        db.runTransaction { tx ->
            val profile = tx.get(profileRef)
            require(profile.exists()) { "Profile no longer exists." }
            val old = profile.getString("username").orEmpty()
            if (username != old) {
                val nextRef = db.collection("usernames").document(username)
                val next = tx.get(nextRef)
                val oldRef = old.takeIf { it.isNotBlank() }?.let { db.collection("usernames").document(it) }
                val previous = oldRef?.let { tx.get(it) }
                require(!next.exists() || next.getString("uid") == uid) { "Username is already taken." }
                if (oldRef != null && previous?.getString("uid") == uid) tx.delete(oldRef)
                tx.set(nextRef, mapOf("uid" to uid))
            }
            val changes = mutableMapOf<String, Any>("username" to username, "displayName" to displayName)
            if (avatarUrl != null) changes["avatarUrl"] = avatarUrl
            tx.update(profileRef, changes)
            Unit
        }.await()
    }

    suspend fun counts(uid: String): Triple<Long, Long, Long> {
        val friends = db.collection("friendships").whereArrayContains("users", uid).count().get(AggregateSource.SERVER).await().count
        val contacts = db.collection("contacts").whereEqualTo("userId", uid).count().get(AggregateSource.SERVER).await().count
        val transactions = db.collection("transactions").whereEqualTo("createdBy", uid).count().get(AggregateSource.SERVER).await().count
        return Triple(friends, contacts, transactions)
    }

    override suspend fun createProfile(user: SessionUser, username: String, displayName: String) {
        val nameRef = db.collection("usernames").document(username)
        val profileRef = db.collection("users").document(user.uid)
        val colors = listOf("#FF0054", "#00D9FF", "#FF9500", "#4ADE80", "#8B5CF6", "#F97316", "#3B82F6", "#EC4899", "#10B981", "#F59E0B")
        val profile = mapOf(
            "uid" to user.uid, "username" to username, "displayName" to displayName,
            "email" to user.email.orEmpty(), "avatarColor" to colors.random(),
            "createdAt" to Instant.now().toString(),
            "stats" to mapOf("totalOwedToMe" to 0, "totalIOwe" to 0)
        )
        db.runTransaction { tx ->
            val name = tx.get(nameRef)
            val existing = tx.get(profileRef)
            require(!name.exists() || name.getString("uid") == user.uid) { "Username is already taken." }
            if (!existing.exists()) {
                tx.set(profileRef, profile)
                tx.set(nameRef, mapOf("uid" to user.uid))
            }
            Unit
        }.await()
    }
}

class FirebaseAvatarStorage(private val storage: FirebaseStorage) {
    suspend fun upload(uid: String, image: Uri): String {
        val ref = storage.reference.child("avatars/$uid/profile.jpg")
        ref.putFile(image).await()
        return ref.downloadUrl.await().toString()
    }
}

/** Bounded read primitives for the next feature phases. */
class FirestoreLedgerReader(private val db: FirebaseFirestore) {
    suspend fun accounts(uid: String) = db.collection("accounts").whereEqualTo("userId", uid)
        .get().await().documents.map { LegacyMappers.account(it.id, it.data.orEmpty()) }

    suspend fun recentTransactions(uid: String, pageSize: Long = 30): List<com.budgett.app.domain.PersonalTransaction> =
        db.collection("transactions").whereEqualTo("createdBy", uid)
            .orderBy("createdAt", com.google.firebase.firestore.Query.Direction.DESCENDING)
            .limit(pageSize.coerceIn(1, 100)).get().await().documents
            .map { LegacyMappers.transaction(it.id, it.data.orEmpty()) }
}
