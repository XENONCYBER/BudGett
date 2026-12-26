package com.budgett.app.data.history

import com.budgett.app.data.firebase.LegacyMappers
import com.budgett.app.domain.*
import com.google.firebase.firestore.*
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.tasks.await
import java.time.format.DateTimeFormatterBuilder

data class StreamCursor(
    val last: DocumentSnapshot? = null, val buffer: List<HistoryRow> = emptyList(), val exhausted: Boolean = false
)
data class HistoryCursor(val streams: List<StreamCursor>)
data class HistoryPage(val rows: List<HistoryRow>, val next: HistoryCursor?)

interface HistoryRepository {
    suspend fun settlement(uid: String, id: String): HistoryRow?
    suspend fun page(uid: String, window: DateWindow, settlements: Boolean, cursor: HistoryCursor? = null): HistoryPage
}

class FirestoreHistoryRepository(private val db: FirebaseFirestore) : HistoryRepository {
    private val iso = DateTimeFormatterBuilder().appendInstant(3).toFormatter()
    private val batch = 75L
    private fun query(uid: String, window: DateWindow, stream: Int): Query {
        val field = if (stream == 2) "timestamp" else "date"
        var q: Query = when (stream) {
            0 -> db.collection("transactions").whereEqualTo("createdBy", uid)
            1 -> db.collection("transactions").whereArrayContains("users", uid)
            else -> db.collection("settlements").whereArrayContains("users", uid)
        }
        window.start?.let { q = q.whereGreaterThanOrEqualTo(field, iso.format(it)) }
        window.endExclusive?.let { q = q.whereLessThan(field, iso.format(it)) }
        return q.orderBy(field, Query.Direction.DESCENDING).limit(batch)
    }
    private fun row(doc: DocumentSnapshot, stream: Int, uid: String): HistoryRow? {
        val data = doc.data.orEmpty()
        if (stream == 2) {
            val s = LegacyMappers.settlement(doc.id, data)
            val date = s.timestamp ?: return null
            val other = if (s.payerId == uid) s.receiverName else s.payerName
            return HistoryRow(s.id, HistoryKind.SETTLEMENT, "Settlement with ${other.ifBlank { "friend" }}",
                "other", s.amount, date, s.accountId, s.status)
        }
        val t = LegacyMappers.transaction(doc.id, data)
        // Creator and participant streams overlap. Keep the creator copy.
        if (stream == 1 && t.createdBy == uid) return null
        val date = t.date ?: return null
        val kind = if (t.amount.minor < 0 || t.type == "expense") HistoryKind.EXPENSE else HistoryKind.INCOME
        val owned = t.createdBy == uid
        val amount = if (owned) t.amount else {
            val share = t.participants.firstOrNull { it.uid == uid }?.amount ?: return null
            Money(if (kind == HistoryKind.EXPENSE) -kotlin.math.abs(share.minor) else kotlin.math.abs(share.minor))
        }
        return HistoryRow(t.id, kind, t.title, t.category, amount, date, if (owned) t.accountId else null, owned = owned)
    }
    override suspend fun settlement(uid: String, id: String): HistoryRow? {
        val doc = db.collection("settlements").document(id).get(Source.DEFAULT).await()
        if (!doc.exists() || (doc.get("users") as? List<*>)?.contains(uid) != true) return null
        return row(doc, 2, uid)
    }
    override suspend fun page(uid: String, window: DateWindow, settlements: Boolean, cursor: HistoryCursor?): HistoryPage =
        coroutineScope {
            val count = if (settlements) 3 else 1
            val streams = (cursor?.streams ?: List(count) { StreamCursor() }).toMutableList()
            require(streams.size == count)
            val output = mutableListOf<HistoryRow>()
            while (output.size < 100) {
                val empty = streams.indices.filter { streams[it].buffer.isEmpty() && !streams[it].exhausted }
                if (empty.isNotEmpty()) {
                    val fetched = empty.map { index ->
                        async {
                            val current = streams[index]
                            val base = query(uid, window, index)
                            val q = current.last?.let { base.startAfter(it) } ?: base
                            val snap = q.get(Source.SERVER).await()
                            index to StreamCursor(snap.documents.lastOrNull() ?: current.last,
                                snap.documents.mapNotNull { row(it, index, uid) }.sortedWith(HistoryMath.order),
                                snap.size() < batch)
                        }
                    }.map { it.await() }
                    fetched.forEach { (index, value) -> streams[index] = value }
                    // A page can contain only duplicate or malformed rows.
                    if (streams.any { it.buffer.isEmpty() && !it.exhausted }) continue
                }
                val best = HistoryMath.newestStream(streams.map { it.buffer.firstOrNull() }) ?: break
                output += streams[best].buffer.first()
                streams[best] = streams[best].copy(buffer = streams[best].buffer.drop(1))
            }
            HistoryPage(output, if (streams.all { it.exhausted && it.buffer.isEmpty() }) null else HistoryCursor(streams))
        }
}
