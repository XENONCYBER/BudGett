package com.budgett.app.data.notifications

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.budgett.app.domain.*
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import org.json.JSONArray
import org.json.JSONObject

private val Context.inboxStore by preferencesDataStore(name = "budgett_inbox")

class InboxStore(context: Context, private val uid: String) {
    private val store = context.applicationContext.inboxStore
    private val key = stringPreferencesKey("inbox_$uid")
    private val deleted = stringPreferencesKey("deleted_$uid")
    private fun decode(raw: String?): List<InboxItem> = runCatching {
        val a = JSONArray(raw ?: "[]")
        (0 until a.length()).mapNotNull { i -> runCatching {
            val o = a.getJSONObject(i)
            InboxItem(o.getString("id"), InboxType.valueOf(o.getString("type")), o.getString("title"),
                o.getString("message"), o.getLong("created"), o.getLong("expires"), o.optBoolean("read"),
                o.optBoolean("hidden"), InboxStatus.valueOf(o.getString("status")),
                o.optString("target").takeIf { it.isNotEmpty() }, o.optString("person").takeIf { it.isNotEmpty() })
        }.getOrNull() }
    }.getOrDefault(emptyList())
    private fun encode(items: List<InboxItem>) = JSONArray().apply {
        items.forEach { n -> put(JSONObject().apply {
            put("id", n.id); put("type", n.type.name); put("title", n.title); put("message", n.message)
            put("created", n.createdAt); put("expires", n.expiresAt); put("read", n.read); put("hidden", n.hidden)
            put("status", n.status.name); put("target", n.targetId.orEmpty()); put("person", n.personId.orEmpty())
        }) }
    }.toString()
    val items: Flow<List<InboxItem>> = store.data.map { decode(it[key]).map { n -> InboxRules.archiveExpired(n, System.currentTimeMillis()) } }
    private suspend fun update(change: (List<InboxItem>, Set<String>) -> Pair<List<InboxItem>, Set<String>>) {
        store.edit { p ->
            val ids = runCatching {
                val a = JSONArray(p[deleted] ?: "[]")
                (0 until a.length()).map { a.getString(it) }.toSet()
            }.getOrDefault(emptySet())
            val (next, removed) = change(decode(p[key]), ids)
            p[key] = encode(next.sortedByDescending { it.createdAt }.take(300).map {
                InboxRules.archiveExpired(it, System.currentTimeMillis())
            })
            p[deleted] = JSONArray(removed.toList().takeLast(1000)).toString()
        }
    }
    suspend fun ingest(items: List<InboxItem>) = update { old, removed ->
        val map = old.associateBy { it.id }.toMutableMap()
        items.forEach { n ->
            if (n.id !in removed) {
                val prior = map[n.id]
                map[n.id] = if (prior == null) n else {
                    val changed = prior.status != n.status && !prior.hidden
                    prior.copy(title = n.title, message = n.message, status = n.status,
                        read = if (changed) false else prior.read, targetId = n.targetId, personId = n.personId)
                }
            }
        }
        map.values.toList() to removed
    }
    suspend fun merge(items: List<InboxItem>) = update { old, removed ->
        val existing = old.map { it.id }.toSet()
        (old + items.filter { it.id !in existing && it.id !in removed }.distinctBy { it.id }) to removed
    }
    suspend fun read(id: String) = update { old, removed -> old.map { if (it.id == id) it.copy(read = true) else it } to removed }
    suspend fun readAll() = update { old, removed -> old.map { it.copy(read = true) } to removed }
    suspend fun archive(id: String) = update { old, removed -> old.map { if (it.id == id) it.copy(hidden = true, read = true) else it } to removed }
    suspend fun remove(id: String) = update { old, removed -> old.filterNot { it.id == id } to (removed + id) }
}
