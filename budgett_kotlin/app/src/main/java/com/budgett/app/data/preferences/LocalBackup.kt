package com.budgett.app.data.preferences

import com.budgett.app.data.notifications.InboxStore
import com.budgett.app.domain.*
import kotlinx.coroutines.flow.first
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant

/** Portable local settings only. Firestore records are never included or modified. */
class LocalBackup(private val preferences: PreferencesRepository, private val catalog: LocalCatalog,
    private val inbox: InboxStore) {
    suspend fun export(): String {
        val p = preferences.preferences.first()
        val settings = JSONObject().put("currency", p.currency.name).put("defaultAccountId", p.defaultAccountId ?: JSONObject.NULL)
            .put("defaultCategoryId", p.defaultCategoryId ?: JSONObject.NULL).put("hapticEnabled", p.haptics)
            .put("notificationsEnabled", p.notifications)
        val cats = JSONArray()
        catalog.categories.first().forEach { c -> cats.put(JSONObject().put("id", c.id).put("name", c.label)
            .put("icon", c.icon).put("color", c.color).put("archived", c.archived).put("createdAt", c.createdAt ?: JSONObject.NULL)) }
        val quick = JSONArray()
        catalog.quick.first().forEach { t -> quick.put(JSONObject().put("id", t.id).put("title", t.title)
            .put("amount", t.amount.toMajor()).put("type", t.type.wire).put("category", t.category)
            .put("accountId", t.accountId ?: JSONObject.NULL).put("note", t.note).put("usageCount", t.usage)
            .put("lastUsed", t.lastUsed ?: JSONObject.NULL).put("createdAt", t.createdAt ?: JSONObject.NULL)) }
        val notifications = JSONArray()
        inbox.items.first().forEach { n -> notifications.put(JSONObject().put("id", n.id).put("type", n.type.name)
            .put("title", n.title).put("message", n.message).put("createdAt", n.createdAt).put("expiresAt", n.expiresAt)
            .put("read", n.read).put("hidden", n.hidden).put("status", n.status.name)
            .put("targetId", n.targetId ?: JSONObject.NULL).put("personId", n.personId ?: JSONObject.NULL)) }
        return JSONObject().put("version", 1).put("budgett-settings", settings)
            .put("budgett-categories", JSONObject().put("customCategories", cats))
            .put("budgett-quick-transactions", JSONObject().put("quickTransactions", quick))
            .put("notification-storage", JSONObject().put("notifications", notifications)).toString(2)
    }
    private fun state(root: JSONObject, key: String): JSONObject? {
        val raw = root.opt(key) ?: return null
        val obj = when (raw) { is JSONObject -> raw; is String -> JSONObject(raw); else -> return null }
        return obj.optJSONObject("state") ?: obj
    }
    private fun nullable(o: JSONObject, key: String) = if (o.isNull(key)) null else o.optString(key).takeIf { it.isNotBlank() }
    private fun millis(value: Any?, fallback: Long): Long = when (value) {
        is Number -> value.toLong()
        is String -> runCatching { Instant.parse(value).toEpochMilli() }.getOrDefault(fallback)
        else -> fallback
    }
    suspend fun importData(raw: String) {
        val root = JSONObject(raw)
        require(root.optInt("version", 1) == 1) { "Unsupported backup version." }
        val settings = state(root, "budgett-settings")
        val cats = state(root, "budgett-categories")?.optJSONArray("customCategories")
        val quick = state(root, "budgett-quick-transactions")?.optJSONArray("quickTransactions")
        val notices = state(root, "notification-storage")?.optJSONArray("notifications")
        require(settings != null || cats != null || quick != null || notices != null) { "No Budgett local data found." }
        fun objects(a: JSONArray?) = if (a == null) emptyList() else (0 until a.length()).map { a.getJSONObject(it) }
        // Validate the entire file before changing any store.
        val categories = objects(cats).map { o ->
            Category(o.getString("id"), o.getString("name"), o.optString("icon", "other"),
                o.optString("color", "#C9AC72"), o.optBoolean("archived"), nullable(o, "createdAt"))
        }
        require(categories.all { it.id.isNotBlank() && it.label.isNotBlank() })
        val templates = objects(quick).map { o ->
            QuickTemplate(o.getString("id"), o.getString("title"), Money.fromMajor(o.getDouble("amount")),
                EntryType.valueOf(o.getString("type").uppercase()), o.getString("category"),
                nullable(o, "accountId"), o.optString("note").takeUnless { it == "null" }.orEmpty(),
                o.optInt("usageCount"), lastUsed = nullable(o, "lastUsed"), createdAt = nullable(o, "createdAt"))
        }
        require(templates.all { it.id.isNotBlank() && it.title.isNotBlank() && it.amount.minor > 0 })
        val now = System.currentTimeMillis()
        val notifications = objects(notices).map { o ->
            val type = InboxType.valueOf(o.getString("type").uppercase())
            val created = millis(o.opt("createdAt"), now)
            val data = o.optJSONObject("data")
            InboxItem(o.getString("id"), type, o.getString("title"), o.getString("message"), created,
                millis(o.opt("expiresAt"), created + 15 * 86400000L), o.optBoolean("read"), o.optBoolean("hidden"),
                runCatching { InboxStatus.valueOf(o.optString("status").uppercase()) }.getOrDefault(InboxStatus.PENDING),
                nullable(o, "targetId") ?: nullable(o, "relatedTransactionId") ?: data?.let { nullable(it, "sharedTransactionId") ?: nullable(it, "settlementId") },
                nullable(o, "personId") ?: nullable(o, "fromUid") ?: data?.let { nullable(it, "friendId") })
        }
        val prefs = settings?.let {
            BudgettPreferences(DisplayCurrency.valueOf(it.optString("currency", "INR")), nullable(it, "defaultAccountId"),
                nullable(it, "defaultCategoryId"), it.optBoolean("hapticEnabled", true), it.optBoolean("notificationsEnabled", true))
        }
        catalog.merge(categories, templates)
        if (prefs != null) preferences.update(prefs)
        inbox.merge(notifications)
    }
}
