package com.budgett.app.data.settlement

import com.budgett.app.domain.*
import com.budgett.app.data.firebase.LegacyMappers
import com.google.firebase.firestore.*
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.tasks.await
import java.time.Instant
import java.time.format.DateTimeFormatterBuilder

class SettlementRepository(private val db: FirebaseFirestore) {
    private val iso = DateTimeFormatterBuilder().appendInstant(3).toFormatter()
    private fun now() = iso.format(Instant.now())
    private fun amount(doc: DocumentSnapshot, field: String) =
        Money.fromMajor(doc.get(field) as? Number ?: error("Amount unavailable."))
    private fun balances(doc: DocumentSnapshot, uid: String, other: String): MutableMap<String, Any> {
        val users = doc.get("users") as? List<*>
        require(doc.exists() && users?.contains(uid) == true && users?.contains(other) == true) { "Friendship unavailable." }
        @Suppress("UNCHECKED_CAST")
        return (doc.get("balances") as? Map<String, Any>).orEmpty().toMutableMap()
    }
    private fun adjust(tx: Transaction, doc: DocumentSnapshot, uid: String, other: String, delta: Long) {
        val b = balances(doc, uid, other)
        val a = Money.fromMajor(b[uid] as? Number ?: 0).minor
        val c = Money.fromMajor(b[other] as? Number ?: 0).minor
        b[uid] = Money(Math.addExact(a, delta)).toMajor()
        b[other] = Money(Math.subtractExact(c, delta)).toMajor()
        tx.update(doc.reference, "balances", b)
    }
    private suspend fun friendship(uid: String, other: String): String =
        db.collection("friendships").whereArrayContains("users", uid).get(Source.SERVER).await().documents
            .firstOrNull { (it.get("users") as? List<*>)?.contains(other) == true }?.id ?: error("Friendship unavailable.")

    fun observe(uid: String): Flow<List<Settlement>> = callbackFlow {
        val listener = db.collection("settlements").whereArrayContains("users", uid)
            .orderBy("timestamp", Query.Direction.DESCENDING).limit(100)
            .addSnapshotListener { snap, error ->
                if (error != null) close(error)
                else if (snap != null) trySend(snap.documents.map { LegacyMappers.settlement(it.id, it.data.orEmpty()) })
            }
        awaitClose { listener.remove() }
    }
    suspend fun page(uid: String, cursor: DocumentSnapshot?): Pair<List<Settlement>, DocumentSnapshot?> {
        val base = db.collection("settlements").whereArrayContains("users", uid)
            .orderBy("timestamp", Query.Direction.DESCENDING).limit(100)
        val snap = (cursor?.let { base.startAfter(it) } ?: base).get(Source.SERVER).await()
        return snap.documents.map { LegacyMappers.settlement(it.id, it.data.orEmpty()) } to
            if (snap.size() < 100) null else snap.documents.lastOrNull()
    }
    suspend fun get(uid: String, id: String): Settlement? {
        val ref = db.collection("settlements").document(id)
        val cached = ref.get().await()
        val doc = if (!cached.exists() && cached.metadata.isFromCache) ref.get(Source.SERVER).await() else cached
        if (!doc.exists() || (doc.get("users") as? List<*>)?.contains(uid) != true) return null
        return LegacyMappers.settlement(id, doc.data.orEmpty())
    }
    suspend fun record(uid: String, name: String, person: Person, operation: String, value: Money,
        accountId: String?, requestId: String?, note: String) {
        require(person.key.kind == PersonKind.FRIEND && person.key.id != uid && value.minor > 0)
        val other = person.key.id
        val friendId = person.friendshipId ?: friendship(uid, other)
        val requested = accountId == null
        require(!requested || requestId == null)
        db.runTransaction { tx ->
            val ref = db.collection("settlements").document(operation)
            val existing = tx.get(ref)
            val friend = tx.get(db.collection("friendships").document(friendId))
            val account = accountId?.let { tx.get(db.collection("accounts").document(it)) }
            val request = requestId?.let { tx.get(db.collection("settlements").document(it)) }
            val b = balances(friend, uid, other)
            if (existing.exists()) {
                require(existing.getString("payerId") == (if (requested) other else uid) &&
                    existing.getString("receiverId") == (if (requested) uid else other) &&
                    amount(existing, "amount") == value) { "This operation was already saved with different values." }
            } else {
                val balance = Money.fromMajor(b[uid] as? Number ?: 0).minor
                if (requested) SettlementRules.request(balance, value.minor)
                else SettlementRules.payment(balance, value.minor)
                if (account != null) require(account.exists() && account.getString("userId") == uid) { "Payment account unavailable." }
                var remaining: Long? = null
                if (request != null) {
                    require(request.exists() && request.getString("status") == "requested" &&
                        request.getString("payerId") == uid && request.getString("receiverId") == other) { "Request unavailable." }
                    val mapped = LegacyMappers.settlement(request.id, request.data.orEmpty())
                    require(!SettlementRules.expired(SettlementStatus.REQUESTED, mapped.expiresAt ?: mapped.timestamp?.plusSeconds(15 * 86400L), Instant.now())) { "Request expired." }
                    remaining = SettlementRules.requestRemainder(mapped.amount.minor, value.minor)
                }
                val time = Instant.now()
                val fields = mutableMapOf<String, Any>(
                    "payerId" to if (requested) other else uid, "payerName" to if (requested) person.name else name,
                    "receiverId" to if (requested) uid else other, "receiverName" to if (requested) name else person.name,
                    "amount" to value.toMajor(), "status" to if (requested) "requested" else "pending",
                    "users" to listOf(uid, other), "timestamp" to iso.format(time),
                    "expiresAt" to iso.format(time.plusSeconds(15 * 86400L)), "autoApproved" to false,
                    "creationOperationId" to operation)
                if (accountId != null) fields["accountId"] = accountId
                if (requestId != null) fields["requestId"] = requestId
                if (note.isNotBlank()) fields["note"] = note.trim()
                tx.set(ref, fields)
                if (!requested) {
                    adjust(tx, friend, uid, other, value.minor)
                    val a = requireNotNull(account)
                    tx.update(a.reference, mapOf("balance" to Money(Math.subtractExact(amount(a, "balance").minor, value.minor)).toMajor(),
                        "ledgerRevision" to ((a.getLong("ledgerRevision") ?: 0) + 1)))
                    if (request != null && remaining != null) {
                        if (remaining == 0L) tx.update(request.reference, "status", "completed")
                        else tx.update(request.reference, "amount", Money(remaining).toMajor())
                    }
                }
            }
            Unit
        }.await()
    }

    suspend fun resolve(uid: String, id: String, accept: Boolean) {
        val ref = db.collection("settlements").document(id)
        val initial = ref.get(Source.SERVER).await()
        require(initial.exists()) { "Settlement unavailable." }
        val payer = initial.getString("payerId") ?: error("Payer unavailable.")
        val receiver = initial.getString("receiverId") ?: error("Recipient unavailable.")
        require(uid == payer || uid == receiver) { "Settlement unavailable." }
        val other = if (uid == payer) receiver else payer
        val friendId = if (!accept && initial.getString("status") == "pending") friendship(uid, other) else null
        db.runTransaction { tx ->
            val current = tx.get(ref)
            require(current.exists() && current.getString("payerId") == payer && current.getString("receiverId") == receiver)
            val status = SettlementStatus.parse(current.getString("status").orEmpty())
            val desired = if (accept) SettlementStatus.COMPLETED else SettlementStatus.REJECTED
            if (status != desired) {
                require(SettlementRules.canResolve(status, uid, payer, receiver, accept)) { "This action is unavailable." }
                val friend = if (status == SettlementStatus.PENDING && !accept && friendId != null)
                    tx.get(db.collection("friendships").document(friendId)) else null
                val account = if (friend != null) {
                    val accountId = current.getString("accountId") ?: error("Original payment account missing.")
                    tx.get(db.collection("accounts").document(accountId))
                } else null
                val request = if (friend != null) current.getString("requestId")?.let {
                    tx.get(db.collection("settlements").document(it))
                } else null
                if (friend != null && account != null) {
                    require(account.exists() && account.getString("userId") == payer) { "Original payment account unavailable." }
                    val value = amount(current, "amount").minor
                    require(value > 0)
                    // Recipient's balance increases when the payer's recorded payment is reversed.
                    adjust(tx, friend, uid, other, value)
                    tx.update(account.reference, mapOf("balance" to Money(Math.addExact(amount(account, "balance").minor, value)).toMajor(),
                        "ledgerRevision" to ((account.getLong("ledgerRevision") ?: 0) + 1)))
                    if (request != null && request.exists() && request.getString("status") in setOf("requested", "completed")) {
                        val restored = if (request.getString("status") == "completed") value
                            else Math.addExact(amount(request, "amount").minor, value)
                        tx.update(request.reference, mapOf("status" to "requested", "amount" to Money(restored).toMajor()))
                    }
                }
                tx.update(ref, "status", if (accept) "completed" else "rejected")
            }
            Unit
        }.await()
    }
}
