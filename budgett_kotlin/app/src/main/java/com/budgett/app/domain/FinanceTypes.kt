package com.budgett.app.domain

import java.math.BigDecimal
import java.math.RoundingMode
import java.time.Instant
import java.time.LocalDate
import java.time.OffsetDateTime
import java.util.Date

/** Amount in paise/cents. Firestore still stores amounts in major units. */
@JvmInline
value class Money(val minor: Long) {
    fun toMajor(): Double = BigDecimal.valueOf(minor, 2).toDouble()

    companion object {
        fun fromMajor(value: Number): Money {
            val decimal = value.toString().toBigDecimalOrNull()
                ?: throw IllegalArgumentException("Invalid amount")
            return Money(decimal.setScale(2, RoundingMode.HALF_UP).movePointRight(2).longValueExact())
        }

        fun parse(text: String): Money? = try {
            text.trim().toBigDecimalOrNull()?.let { fromMajor(it) }
        } catch (_: ArithmeticException) { null }
    }
}

enum class DisplayCurrency { INR, USD, EUR, GBP }

object LegacyDates {
    fun instant(value: Any?): Instant? = when (value) {
        is Instant -> value
        is Date -> value.toInstant()
        is Number -> runCatching { Instant.ofEpochMilli(value.toLong()) }.getOrNull()
        is String -> runCatching { Instant.parse(value) }.getOrNull()
            ?: runCatching { OffsetDateTime.parse(value).toInstant() }.getOrNull()
            ?: runCatching { LocalDate.parse(value).atStartOfDay(java.time.ZoneOffset.UTC).toInstant() }.getOrNull()
        else -> null
    }
}

data class UserProfile(
    val uid: String, val username: String, val displayName: String, val email: String,
    val avatarUrl: String?, val avatarColor: String?, val createdAt: Instant?,
    val totalOwedToMe: Money, val totalIOwe: Money,
)

data class Account(
    val id: String, val userId: String, val name: String, val type: String,
    val balance: Money, val icon: String, val color: String, val isDefault: Boolean,
    val createdAt: Instant?,
)

data class PersonalTransaction(
    val id: String, val title: String, val amount: Money, val category: String,
    val date: Instant?, val createdBy: String, val createdByName: String, val version: Int,
    val participants: List<Participant>, val note: String?, val type: String,
    val accountId: String, val createdAt: Instant?, val updatedAt: Instant?,
)

data class Participant(
    val uid: String, val displayName: String, val username: String, val amount: Money,
    val status: String, val avatarColor: String?,
)

data class Settlement(
    val id: String, val payerId: String, val payerName: String, val receiverId: String,
    val receiverName: String, val amount: Money, val status: String, val note: String?,
    val timestamp: Instant?, val users: List<String>, val accountId: String?,
    val expiresAt: Instant?, val autoApproved: Boolean, val requestId: String?,
)

data class Contact(
    val id: String, val name: String, val phone: String?, val email: String?,
    val avatarColor: String, val balance: Money, val createdAt: Instant?, val updatedAt: Instant?,
)

data class ContactTransaction(
    val id: String, val contactId: String, val type: String, val amount: Money,
    val description: String, val note: String?, val date: Instant?, val settled: Boolean,
    val linkedTransactionId: String?,
)

data class SharedTransaction(
    val id: String, val title: String, val category: String, val note: String?,
    val creatorUid: String, val creatorName: String, val participantUid: String,
    val participantName: String, val participantAmount: Money, val amount: Money?,
    val creatorAmount: Money?, val status: String, val autoApproved: Boolean,
    val settled: Boolean, val createdAt: Instant?, val expiresAt: Instant?,
    val linkedTransactionId: String?,
)

data class FriendRequest(
    val id: String, val fromUid: String, val fromUsername: String, val fromDisplayName: String,
    val toUid: String, val toUsername: String?, val status: String, val createdAt: Instant?,
)

data class Friendship(
    val id: String, val users: List<String>, val balances: Map<String, Money>,
)
