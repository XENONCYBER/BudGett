package com.budgett.app.data.firebase

import com.budgett.app.domain.*
import com.google.firebase.Timestamp

/** Pure mapping apart from Firebase Timestamp normalization. Unknown optional fields are preserved as absent. */
object LegacyMappers {
    private fun date(value: Any?) = LegacyDates.instant(if (value is Timestamp) value.toDate() else value)
    private fun Map<String, Any?>.text(key: String, fallback: String = "") = this[key] as? String ?: fallback
    private fun Map<String, Any?>.number(key: String): Money =
        (this[key] as? Number)?.let { runCatching { Money.fromMajor(it) }.getOrNull() } ?: Money(0)
    @Suppress("UNCHECKED_CAST")
    private fun Any?.fields(): Map<String, Any?> = this as? Map<String, Any?> ?: emptyMap()

    fun profile(id: String, data: Map<String, Any?>): UserProfile {
        val stats = data["stats"].fields()
        return UserProfile(data.text("uid", id), data.text("username"), data.text("displayName"),
            data.text("email"), data["avatarUrl"] as? String, data["avatarColor"] as? String,
            date(data["createdAt"]), stats.number("totalOwedToMe"), stats.number("totalIOwe"))
    }

    fun account(id: String, data: Map<String, Any?>) = Account(
        id, data.text("userId"), data.text("name"), data.text("type", "custom"),
        data.number("balance"), data.text("icon", "wallet"), data.text("color"),
        data["isDefault"] == true, date(data["createdAt"])
    )

    fun transaction(id: String, data: Map<String, Any?>): PersonalTransaction {
        val amount = data.number("amount")
        val participants = (data["participants"] as? List<*>)?.map {
            val p = it.fields()
            Participant(p.text("uid"), p.text("displayName"), p.text("username"), p.number("amount"),
                p.text("status", "active"), p["avatarColor"] as? String)
        } ?: emptyList()
        return PersonalTransaction(id, data.text("title"), amount, data.text("category"),
            date(data["date"]), data.text("createdBy"), data.text("createdByName"),
            (data["version"] as? Number)?.toInt() ?: 1, participants, data["note"] as? String,
            data.text("type", if (amount.minor < 0) "expense" else "income"),
            data.text("accountId", "default"), date(data["createdAt"]), date(data["updatedAt"]))
    }

    fun settlement(id: String, data: Map<String, Any?>) = Settlement(
        id, data.text("payerId"), data.text("payerName"), data.text("receiverId"),
        data.text("receiverName"), data.number("amount"), data.text("status"),
        data["note"] as? String, date(data["timestamp"]),
        (data["users"] as? List<*>)?.filterIsInstance<String>() ?: emptyList(),
        data["accountId"] as? String, date(data["expiresAt"]), data["autoApproved"] == true,
        data["requestId"] as? String
    )

    fun contact(id: String, data: Map<String, Any?>) = Contact(
        id, data.text("name"), data["phone"] as? String, data["email"] as? String,
        data.text("avatarColor"), data.number("balance"), date(data["createdAt"]), date(data["updatedAt"])
    )

    fun contactTransaction(id: String, data: Map<String, Any?>): ContactTransaction {
        val raw = data.number("amount")
        val magnitude = if (raw.minor < 0 && raw.minor != Long.MIN_VALUE) Money(-raw.minor) else raw
        return ContactTransaction(id, data.text("contactId"),
            data.text("type", if (raw.minor >= 0) "gave" else "received"), magnitude,
            data.text("description"), data["note"] as? String, date(data["date"]),
            data["settled"] == true, data["linkedTransactionId"] as? String)
    }

    fun sharedTransaction(id: String, data: Map<String, Any?>) = SharedTransaction(
        id, data.text("title"), data.text("category"), data["note"] as? String,
        data.text("creatorUid"), data.text("creatorName"), data.text("participantUid"),
        data.text("participantName"), data.number("participantAmount"),
        (data["amount"] as? Number)?.let { runCatching { Money.fromMajor(it) }.getOrNull() },
        (data["creatorAmount"] as? Number)?.let { runCatching { Money.fromMajor(it) }.getOrNull() },
        data.text("status", "pending"), data["autoApproved"] == true, data["settled"] == true,
        date(data["createdAt"]), date(data["expiresAt"]), data["linkedTransactionId"] as? String
    )

    fun friendRequest(id: String, data: Map<String, Any?>) = FriendRequest(
        id, data.text("fromUid"), data.text("fromUsername"), data.text("fromDisplayName"),
        data.text("toUid"), data["toUsername"] as? String, data.text("status", "pending"),
        date(data["createdAt"])
    )

    fun friendship(id: String, data: Map<String, Any?>): Friendship {
        val balances = data["balances"].fields().mapNotNull { (uid, value) ->
            (value as? Number)?.let { runCatching { Money.fromMajor(it) }.getOrNull() }?.let { uid to it }
        }.toMap()
        return Friendship(id, (data["users"] as? List<*>)?.filterIsInstance<String>().orEmpty(), balances)
    }
}
