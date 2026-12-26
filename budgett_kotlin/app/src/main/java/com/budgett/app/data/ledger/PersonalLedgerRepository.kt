package com.budgett.app.data.ledger

import com.budgett.app.data.firebase.LegacyMappers
import com.budgett.app.domain.*
import com.google.firebase.firestore.*
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import java.time.Instant
import java.time.format.DateTimeFormatterBuilder

data class LedgerPage<T>(val items: List<T>, val cached: Boolean, val pending: Boolean)
interface PersonalLedgerRepository {
    fun observeAccounts(uid: String): Flow<LedgerPage<Account>>
    fun observeRecent(uid: String): Flow<LedgerPage<PersonalTransaction>>
    suspend fun month(uid: String, start: Instant, end: Instant): List<PersonalTransaction>
    suspend fun transaction(uid: String, id: String): PersonalTransaction?
    suspend fun saveAccount(uid: String, id: String, draft: AccountDraft, original: Account?)
    suspend fun setDefault(uid: String, id: String)
    suspend fun deleteAccount(uid: String, id: String)
    suspend fun createTransaction(uid: String, name: String, id: String, draft: PersonalDraft)
    suspend fun editTransaction(uid: String, id: String, original: PersonalTransaction, draft: PersonalDraft, operationId: String)
    suspend fun deleteTransaction(uid: String, id: String, original: PersonalTransaction)
}

class FirestorePersonalLedger(private val db: FirebaseFirestore) : PersonalLedgerRepository {
    private val accounts get() = db.collection("accounts")
    private val transactions get() = db.collection("transactions")
    private val iso = DateTimeFormatterBuilder().appendInstant(3).toFormatter()
    private fun stamp() = iso.format(Instant.now())
    private fun accountRef(id: String) = accounts.document(id)
    private fun userRef(uid: String) = db.collection("users").document(uid)
    private fun Query.accountFlow(): Flow<LedgerPage<Account>> = callbackFlow {
        val listener = addSnapshotListener(MetadataChanges.INCLUDE) { snap, error ->
            if (error != null) close(error)
            else if (snap != null) trySend(LedgerPage(
                snap.documents.map { LegacyMappers.account(it.id, it.data.orEmpty()) },
                snap.metadata.isFromCache, snap.metadata.hasPendingWrites()
            ))
        }
        awaitClose { listener.remove() }
    }
    override fun observeAccounts(uid: String) = accounts.whereEqualTo("userId", uid).accountFlow()
    override fun observeRecent(uid: String): Flow<LedgerPage<PersonalTransaction>> = callbackFlow {
        val listener = transactions.whereEqualTo("createdBy", uid).orderBy("date", Query.Direction.DESCENDING)
            .limit(20).addSnapshotListener(MetadataChanges.INCLUDE) { snap, error ->
                if (error != null) close(error)
                else if (snap != null) trySend(LedgerPage(
                    snap.documents.map { LegacyMappers.transaction(it.id, it.data.orEmpty()) },
                    snap.metadata.isFromCache, snap.metadata.hasPendingWrites()
                ))
            }
        awaitClose { listener.remove() }
    }

    override suspend fun month(uid: String, start: Instant, end: Instant): List<PersonalTransaction> {
        val base = transactions.whereEqualTo("createdBy", uid)
            .whereGreaterThanOrEqualTo("date", iso.format(start)).whereLessThan("date", iso.format(end))
            .orderBy("date").limit(200)
        val result = mutableListOf<PersonalTransaction>()
        var cursor: DocumentSnapshot? = null
        while (true) {
            val page = (cursor?.let { base.startAfter(it) } ?: base).get(Source.SERVER).await()
            result += page.documents.map { LegacyMappers.transaction(it.id, it.data.orEmpty()) }
            if (page.size() < 200) return result
            require(result.size < 20000) { "Monthly total exceeds the supported read limit." }
            cursor = page.documents.last()
        }
    }
    override suspend fun transaction(uid: String, id: String): PersonalTransaction? {
        val ref = transactions.document(id)
        val cached = ref.get().await()
        val snap = if (!cached.exists() && cached.metadata.isFromCache) ref.get(Source.SERVER).await() else cached
        val creator = snap.getString("createdBy") == uid
        val participant = (snap.get("users") as? List<*>)?.contains(uid) == true
        if (!snap.exists() || (!creator && !participant)) return null
        return LegacyMappers.transaction(id, snap.data.orEmpty())
    }

    private fun owner(snap: DocumentSnapshot, uid: String) {
        require(snap.exists() && snap.getString("userId") == uid) { "Account is unavailable." }
    }
    private fun revision(snap: DocumentSnapshot, field: String) = snap.getLong(field) ?: 0L
    private fun balance(snap: DocumentSnapshot): Money {
        val value = snap.get("balance") as? Number ?: error("Account balance is unavailable.")
        return Money.fromMajor(value)
    }
    private data class AccountSet(val revision: Long, val docs: List<DocumentSnapshot>)
    private suspend fun accountSet(uid: String): AccountSet {
        val user = userRef(uid).get(Source.SERVER).await()
        require(user.exists()) { "Profile is unavailable." }
        val docs = accounts.whereEqualTo("userId", uid).get(Source.SERVER).await().documents
        require(docs.size <= 100) { "Too many accounts to update together." }
        return AccountSet(revision(user, "budgettAccountRevision"), docs)
    }
    private fun checkSet(tx: Transaction, uid: String, set: AccountSet): List<DocumentSnapshot> {
        val user = tx.get(userRef(uid))
        require(user.exists() && revision(user, "budgettAccountRevision") == set.revision) {
            "Accounts changed. Refresh and try again."
        }
        return set.docs.map { tx.get(it.reference) }.also { it.forEach { a -> owner(a, uid) } }
    }
    private fun bumpSet(tx: Transaction, uid: String, set: AccountSet) {
        tx.update(userRef(uid), "budgettAccountRevision", set.revision + 1)
    }

    override suspend fun saveAccount(uid: String, id: String, draft: AccountDraft, original: Account?) {
        draft.validate()
        if (original != null) {
            db.runTransaction { tx ->
                val ref = accountRef(id)
                val snap = tx.get(ref)
                owner(snap, uid)
                val changes = mutableMapOf<String, Any>("name" to draft.name.trim(), "type" to draft.type.wire,
                    "icon" to draft.icon, "color" to draft.color)
                if (draft.balance != original.balance) {
                    require(balance(snap) == original.balance) { "Balance changed. Reopen the account before editing it." }
                    changes["balance"] = draft.balance.toMajor()
                    changes["ledgerRevision"] = revision(snap, "ledgerRevision") + 1
                }
                tx.update(ref, changes)
                Unit
            }.await()
            return
        }
        val set = accountSet(uid)
        db.runTransaction { tx ->
            val existing = tx.get(accountRef(id))
            val current = checkSet(tx, uid, set)
            if (!existing.exists()) {
                tx.set(accountRef(id), mapOf("userId" to uid, "name" to draft.name.trim(), "type" to draft.type.wire,
                    "balance" to draft.balance.toMajor(), "icon" to draft.icon, "color" to draft.color,
                    "isDefault" to current.none { it.getBoolean("isDefault") == true },
                    "createdAt" to stamp(), "ledgerRevision" to 0L))
                bumpSet(tx, uid, set)
            } else {
                owner(existing, uid)
                require(existing.getString("name") == draft.name.trim() && balance(existing) == draft.balance &&
                    existing.getString("type") == draft.type.wire) {
                    "This account was already saved. Open it to make changes."
                }
            }
            Unit
        }.await()
    }

    override suspend fun setDefault(uid: String, id: String) {
        val set = accountSet(uid)
        db.runTransaction { tx ->
            val current = checkSet(tx, uid, set)
            require(current.any { it.id == id }) { "Account is unavailable." }
            current.forEach { tx.update(it.reference, "isDefault", it.id == id) }
            bumpSet(tx, uid, set)
            Unit
        }.await()
    }

    override suspend fun deleteAccount(uid: String, id: String) {
        val set = accountSet(uid)
        val initial = accountRef(id).get(Source.SERVER).await()
        owner(initial, uid)
        val expectedRevision = revision(initial, "ledgerRevision")
        val history = transactions.whereEqualTo("createdBy", uid).whereEqualTo("accountId", id).limit(1)
            .get(Source.SERVER).await()
        require(history.isEmpty) { "Accounts with transaction history cannot be deleted." }
        val settlements = db.collection("settlements").whereArrayContains("users", uid).get(Source.SERVER).await()
        require(settlements.documents.none { it.getString("payerId") == uid && it.getString("accountId") == id }) {
            "Accounts with settlement history cannot be deleted."
        }
        db.runTransaction { tx ->
            val current = checkSet(tx, uid, set)
            val snap = current.firstOrNull { it.id == id } ?: error("Account is unavailable.")
            require(revision(snap, "ledgerRevision") == expectedRevision) { "Account changed. Refresh and try again." }
            require(balance(snap).minor == 0L) { "Only zero-balance accounts can be deleted." }
            if (snap.getBoolean("isDefault") == true) {
                current.filter { it.id != id }.minByOrNull { it.id }?.let { tx.update(it.reference, "isDefault", true) }
            }
            tx.delete(snap.reference)
            bumpSet(tx, uid, set)
            Unit
        }.await()
    }

    private fun fields(uid: String, name: String, draft: PersonalDraft): MutableMap<String, Any> = mutableMapOf(
        "title" to draft.title.trim(), "amount" to draft.type.signed(draft.amount).toMajor(),
        "type" to draft.type.wire, "category" to draft.category, "accountId" to draft.accountId,
        "date" to iso.format(draft.date), "note" to draft.note.trim(), "createdBy" to uid,
        "createdByName" to name, "users" to listOf(uid), "participants" to emptyList<Any>()
    )
    private fun matches(snap: DocumentSnapshot, draft: PersonalDraft): Boolean =
        snap.getString("title") == draft.title.trim() &&
            (snap.get("amount") as? Number)?.let { runCatching { Money.fromMajor(it) }.getOrNull() } == draft.type.signed(draft.amount) &&
            snap.getString("accountId") == draft.accountId && snap.getString("category") == draft.category &&
            snap.getString("note").orEmpty() == draft.note.trim() && snap.getString("type") == draft.type.wire

    private fun adjust(tx: Transaction, snap: DocumentSnapshot, delta: Money) {
        val next = Money(Math.addExact(balance(snap).minor, delta.minor))
        tx.update(snap.reference, mapOf("balance" to next.toMajor(), "ledgerRevision" to revision(snap, "ledgerRevision") + 1))
    }
    override suspend fun createTransaction(uid: String, name: String, id: String, draft: PersonalDraft) {
        draft.validate()
        db.runTransaction { tx ->
            val ref = transactions.document(id)
            val existing = tx.get(ref)
            if (existing.exists()) {
                require(existing.getString("createdBy") == uid && existing.getString("creationOperationId") == id) {
                    "Transaction ID is already in use."
                }
                require(matches(existing, draft)) { "This transaction was already saved. Open it to make changes." }
            } else {
                val account = tx.get(accountRef(draft.accountId))
                owner(account, uid)
                val now = stamp()
                tx.set(ref, fields(uid, name, draft) + mapOf("createdAt" to now, "updatedAt" to now,
                    "version" to 1, "creationOperationId" to id))
                adjust(tx, account, draft.type.signed(draft.amount))
            }
            Unit
        }.await()
    }

    // Linked records are handled in Phase 5. Query the links even if an old document lacks participants.
    private suspend fun requireUnlinked(uid: String, id: String) {
        val contacts = db.collection("contactTransactions").whereEqualTo("userId", uid)
            .whereEqualTo("linkedTransactionId", id).limit(1).get(Source.SERVER).await()
        val shared = db.collection("sharedTransactions").whereEqualTo("creatorUid", uid)
            .whereEqualTo("linkedTransactionId", id).limit(1).get(Source.SERVER).await()
        require(contacts.isEmpty && shared.isEmpty) { "Linked transactions cannot be changed in this version." }
    }
    override suspend fun editTransaction(uid: String, id: String, original: PersonalTransaction, draft: PersonalDraft, operationId: String) {
        draft.validate()
        require(original.participants.isEmpty()) { "Split transactions cannot be changed in this version." }
        requireUnlinked(uid, id)
        db.runTransaction { tx ->
            val ref = transactions.document(id)
            val snap = tx.get(ref)
            require(snap.exists() && snap.getString("createdBy") == uid) { "Transaction is unavailable." }
            if (snap.getString("lastOperationId") == operationId) {
                require(matches(snap, draft)) { "The previous edit was saved. Reopen the transaction to make changes." }
            } else {
                val old = LegacyMappers.transaction(id, snap.data.orEmpty())
                require(old.version == original.version && old.amount == original.amount && old.accountId == original.accountId) {
                    "Transaction changed. Reopen it before editing."
                }
                require(old.participants.isEmpty()) { "Split transactions cannot be changed in this version." }
                val changes = FinanceMath.deltas(old.accountId, old.amount, draft.accountId, draft.type.signed(draft.amount))
                val accountSnaps = changes.keys.associateWith { tx.get(accountRef(it)).also { s -> owner(s, uid) } }
                changes.forEach { (account, delta) -> adjust(tx, accountSnaps.getValue(account), delta) }
                val update = fields(uid, old.createdByName, draft).toMutableMap()
                update.remove("participants")
                update.remove("users")
                tx.update(ref, update + mapOf("updatedAt" to stamp(), "version" to old.version + 1, "lastOperationId" to operationId))
            }
            Unit
        }.await()
    }
    override suspend fun deleteTransaction(uid: String, id: String, original: PersonalTransaction) {
        require(original.participants.isEmpty()) { "Split transactions cannot be deleted in this version." }
        requireUnlinked(uid, id)
        db.runTransaction { tx ->
            val ref = transactions.document(id)
            val snap = tx.get(ref)
            if (snap.exists()) {
                require(snap.getString("createdBy") == uid) { "Transaction is unavailable." }
                val old = LegacyMappers.transaction(id, snap.data.orEmpty())
                require(old.version == original.version && old.amount == original.amount && old.accountId == original.accountId &&
                    old.participants.isEmpty()) { "Transaction changed. Reopen it before deleting." }
                val account = tx.get(accountRef(old.accountId))
                owner(account, uid)
                adjust(tx, account, Money(Math.negateExact(old.amount.minor)))
                tx.delete(ref)
            }
            Unit
        }.await()
    }
}
