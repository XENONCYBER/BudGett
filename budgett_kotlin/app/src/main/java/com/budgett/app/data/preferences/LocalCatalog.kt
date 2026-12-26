package com.budgett.app.data.preferences

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.budgett.app.domain.*
import kotlinx.coroutines.flow.map
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.util.UUID

private val Context.catalogStore by preferencesDataStore(name = "budgett_catalog")
data class QuickTemplate(
    val id: String, val title: String, val amount: Money, val type: EntryType,
    val category: String, val accountId: String?, val note: String, val usage: Int = 0,
    val lastOperation: String? = null, val lastUsed: String? = null, val createdAt: String? = null,
)

class LocalCatalog(context: Context, uid: String) {
    private val store = context.applicationContext.catalogStore
    private val templatesKey = stringPreferencesKey("${uid}_templates")
    private val categoriesKey = stringPreferencesKey("${uid}_categories")
    private fun templates(raw: String?): List<QuickTemplate> = runCatching {
        val array = JSONArray(raw ?: "[]")
        (0 until array.length()).mapNotNull { i -> runCatching {
            val o = array.getJSONObject(i)
            QuickTemplate(o.getString("id"), o.getString("title"), Money(o.getLong("amount")),
                EntryType.valueOf(o.getString("type")), o.getString("category"),
                o.optString("account").takeIf { it.isNotEmpty() }, o.optString("note"), o.optInt("usage"),
                o.optString("operation").takeIf { it.isNotEmpty() }, o.optString("lastUsed").takeIf { it.isNotEmpty() }, o.optString("createdAt").takeIf { it.isNotEmpty() })
        }.getOrNull() }
    }.getOrDefault(emptyList())
    private fun encode(items: List<QuickTemplate>): String = JSONArray().apply {
        items.forEach { t -> put(JSONObject().apply {
            put("id", t.id); put("title", t.title); put("amount", t.amount.minor)
            put("type", t.type.name); put("category", t.category); put("account", t.accountId ?: "")
            put("note", t.note); put("usage", t.usage); put("operation", t.lastOperation ?: "")
            put("lastUsed", t.lastUsed.orEmpty()); put("createdAt", t.createdAt.orEmpty())
        }) }
    }.toString()
    private fun categories(raw: String?): List<Category> = runCatching {
        val a = JSONArray(raw ?: "[]")
        (0 until a.length()).map { i -> a.getJSONObject(i).let {
            Category(it.getString("id"), it.getString("name"), it.optString("icon", "other"),
                it.optString("color", "#C9AC72"), it.optBoolean("archived"), it.optString("createdAt").takeIf { v -> v.isNotEmpty() })
        } }
    }.getOrDefault(emptyList())
    private fun encodeCategories(items: List<Category>) = JSONArray().apply {
        items.forEach { c -> put(JSONObject().put("id", c.id).put("name", c.label)
            .put("icon", c.icon).put("color", c.color).put("archived", c.archived).put("createdAt", c.createdAt.orEmpty())) }
    }.toString()
    val quick = store.data.map { templates(it[templatesKey]) }
    val categories = store.data.map { categories(it[categoriesKey]) }
    suspend fun saveCategory(id: String?, name: String, icon: String, color: String): String {
        require(name.trim().isNotEmpty()) { "Enter a category name." }
        val key = id ?: "custom_${UUID.randomUUID()}"
        store.edit { p ->
            val old = categories(p[categoriesKey])
            require(id == null || old.any { it.id == id && !it.archived }) { "Category unavailable." }
            CatalogRules.validateName(name, key, builtInCategories + old)
            p[categoriesKey] = encodeCategories(old.filterNot { it.id == key } + Category(key, name.trim(), icon, color, createdAt = old.find { it.id == key }?.createdAt ?: Instant.now().toString()))
        }
        return key
    }
    suspend fun addCategory(name: String) = saveCategory(null, name, "other", "#C9AC72")
    suspend fun archiveCategory(id: String) {
        store.edit { p -> p[categoriesKey] = encodeCategories(categories(p[categoriesKey]).map {
            if (it.id == id) it.copy(archived = true) else it
        }) }
    }
    suspend fun saveTemplate(template: QuickTemplate) {
        require(template.title.isNotBlank() && template.amount.minor > 0 && template.category.isNotBlank())
        store.edit { p ->
            val old = templates(p[templatesKey])
            val prior = old.find { it.id == template.id }
            val updated = template.copy(title = template.title.trim(), usage = prior?.usage ?: 0,
                lastOperation = prior?.lastOperation, lastUsed = prior?.lastUsed, createdAt = prior?.createdAt ?: template.createdAt ?: Instant.now().toString())
            p[templatesKey] = encode(old.filterNot { it.id == template.id } + updated)
        }
    }
    suspend fun add(draft: PersonalDraft) {
        draft.validate()
        saveTemplate(QuickTemplate(UUID.randomUUID().toString(), draft.title.trim(), draft.amount,
            draft.type, draft.category, draft.accountId, draft.note))
    }
    suspend fun used(id: String, operation: String) {
        store.edit { p ->
            p[templatesKey] = encode(templates(p[templatesKey]).map {
                if (it.id == id && it.lastOperation != operation) it.copy(usage = it.usage + 1,
                    lastOperation = operation, lastUsed = Instant.now().toString()) else it
            })
        }
    }
    suspend fun merge(incoming: List<Category>, quick: List<QuickTemplate>) {
        store.edit { p ->
            val old = categories(p[categoriesKey])
            val templates = templates(p[templatesKey])
            p[categoriesKey] = encodeCategories(old + incoming.filter { c -> old.none { it.id == c.id } }.distinctBy { it.id })
            p[templatesKey] = encode(templates + quick.filter { t -> templates.none { it.id == t.id } }.distinctBy { it.id })
        }
    }
    suspend fun remove(id: String) { store.edit { p -> p[templatesKey] = encode(templates(p[templatesKey]).filterNot { it.id == id }) } }
}
