package com.budgett.app.data.notifications

import android.content.Context
import com.budgett.app.domain.*
import com.budgett.app.data.firebase.LegacyMappers
import com.budgett.app.data.preferences.PreferencesRepository
import com.budgett.app.data.settlement.SettlementController
import com.google.firebase.firestore.*
import kotlinx.coroutines.*
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.*
import java.time.Instant

class InboxController(context: Context, val uid: String, private val db: FirebaseFirestore,
    private val settlements: SettlementController) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    val store = InboxStore(context, uid)
    private val mutable = MutableStateFlow<List<InboxItem>>(emptyList())
    val items = mutable.asStateFlow()
    private val errorState = MutableStateFlow<String?>(null)
    val error = errorState.asStateFlow()
    private val preferences = PreferencesRepository(context, uid)
    private fun watch(q: Query): Flow<List<DocumentSnapshot>> = callbackFlow {
        val listener = q.addSnapshotListener { snap, e ->
            if (e != null) close(e) else if (snap != null) trySend(snap.documents)
        }
        awaitClose { listener.remove() }
    }
    private fun make(id: String, type: InboxType, title: String, message: String, created: Instant?,
        expires: Instant?, status: InboxStatus, target: String?, person: String?): InboxItem? {
        val time = created ?: return null
        return InboxItem(id, type, title, message, time.toEpochMilli(),
            (expires ?: time.plusSeconds(15 * 86400L)).toEpochMilli(), status = status, targetId = target, personId = person)
    }
    private var started = false
    fun start() {
        if (started) return
        started = true
        scope.launch { store.items.catch { errorState.value = "Local inbox unavailable." }.collect { mutable.value = it } }
        scope.launch {
            val enabled = preferences.preferences.map { it.notifications }.distinctUntilChanged()
            enabled.collectLatest { active ->
                if (!active) return@collectLatest
                settlements.acquire()
                try {
                coroutineScope {
                    launch {
                        watch(db.collection("friendRequests").whereEqualTo("toUid", uid)
                            .orderBy("createdAt", Query.Direction.DESCENDING).limit(100))
                            .catch { errorState.value = "Request notifications unavailable." }
                            .collect { docs -> store.ingest(docs.mapNotNull { d ->
                                val r = LegacyMappers.friendRequest(d.id, d.data.orEmpty())
                                make("request:${r.id}", InboxType.FRIEND_REQUEST, "Friend request",
                                    "${r.fromDisplayName} sent a friend request.", r.createdAt, null,
                                    when (r.status) { "pending" -> InboxStatus.PENDING; "rejected" -> InboxStatus.REJECTED; else -> InboxStatus.APPROVED }, r.id, r.fromUid)
                            }) }
                    }
                    launch {
                        watch(db.collection("sharedTransactions").whereArrayContains("users", uid)
                            .orderBy("createdAt", Query.Direction.DESCENDING).limit(100))
                            .catch { errorState.value = "Shared notifications unavailable." }
                            .collect { docs -> store.ingest(docs.mapNotNull { d ->
                                val s = LegacyMappers.sharedTransaction(d.id, d.data.orEmpty())
                                if (s.participantUid != uid) null else make("shared:${s.id}", InboxType.TRANSACTION,
                                    "Shared expense", "${s.creatorName} shared ${s.title}.", s.createdAt, s.expiresAt,
                                    when (s.status) { "approved" -> InboxStatus.APPROVED; "rejected" -> InboxStatus.REJECTED; else -> InboxStatus.PENDING }, s.id, s.creatorUid)
                            }) }
                    }
                    launch {
                        settlements.state.collect { state ->
                            store.ingest(state.rows.mapNotNull { s ->
                                val status = SettlementStatus.parse(s.status)
                                val relevant = when (status) {
                                    SettlementStatus.REQUESTED -> s.payerId == uid
                                    SettlementStatus.PENDING -> s.receiverId == uid
                                    SettlementStatus.COMPLETED, SettlementStatus.REJECTED -> s.payerId == uid || s.receiverId == uid
                                    else -> false
                                }
                                if (!relevant) null else make("settlement:${s.id}", InboxType.SETTLEMENT,
                                    "Settlement ${s.status}", "${s.payerName} → ${s.receiverName}",
                                    s.timestamp, s.expiresAt,
                                    when (status) { SettlementStatus.COMPLETED -> InboxStatus.APPROVED; SettlementStatus.REJECTED -> InboxStatus.REJECTED; else -> InboxStatus.PENDING },
                                    s.id, if (s.payerId == uid) s.receiverId else s.payerId)
                            })
                        }
                    }
                }
                } finally { settlements.release() }
            }
        }
        // Re-evaluate local expiry while the app is open.
        scope.launch {
            while (isActive) { delay(60000); mutable.update { rows -> rows.map { InboxRules.archiveExpired(it, System.currentTimeMillis()) } } }
        }
    }
    fun update(action: suspend InboxStore.() -> Unit) { scope.launch { runCatching { store.action() }
        .onFailure { errorState.value = "Unable to update the local inbox." } } }
    fun close() { scope.cancel() }
}
