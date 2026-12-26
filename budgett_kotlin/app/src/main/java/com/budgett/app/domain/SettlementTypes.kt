package com.budgett.app.domain

import java.time.Instant

enum class SettlementStatus { REQUESTED, PENDING, COMPLETED, REJECTED, UNKNOWN;
    companion object {
        fun parse(value: String) = entries.firstOrNull { it.name.equals(value, true) } ?: UNKNOWN
    }
}

object SettlementRules {
    fun expired(status: SettlementStatus, expires: Instant?, now: Instant) =
        status == SettlementStatus.REQUESTED && expires != null && !now.isBefore(expires)
    fun payment(balance: Long, amount: Long) {
        require(balance < 0 && amount > 0 && amount <= Math.negateExact(balance)) {
            "Payment exceeds the amount you owe or the balance direction changed."
        }
    }
    fun request(balance: Long, amount: Long) {
        require(balance > 0 && amount > 0 && amount <= balance) { "Request exceeds the amount owed to you." }
    }
    fun requestRemainder(remaining: Long, payment: Long): Long {
        require(payment > 0 && payment <= remaining) { "Payment exceeds the request." }
        return remaining - payment
    }
    fun canResolve(status: SettlementStatus, uid: String, payer: String, receiver: String, accept: Boolean): Boolean =
        when (status) {
            SettlementStatus.PENDING -> uid == receiver
            SettlementStatus.REQUESTED -> !accept && (uid == payer || uid == receiver)
            else -> false
        }
}

enum class InboxType { TRANSACTION, SETTLEMENT, FRIEND_REQUEST, REMINDER, SYSTEM }
enum class InboxStatus { PENDING, APPROVED, REJECTED, EXPIRED }
data class InboxItem(
    val id: String, val type: InboxType, val title: String, val message: String,
    val createdAt: Long, val expiresAt: Long, val read: Boolean = false, val hidden: Boolean = false,
    val status: InboxStatus = InboxStatus.PENDING, val targetId: String? = null, val personId: String? = null,
)
object InboxRules {
    fun archiveExpired(item: InboxItem, now: Long): InboxItem =
        if (!item.hidden && now >= item.expiresAt)
            item.copy(hidden = true, read = true,
                status = if (item.status == InboxStatus.PENDING) InboxStatus.EXPIRED else item.status)
        else item
    fun unread(items: List<InboxItem>) = items.count { !it.hidden && !it.read }
}
