package com.budgett.app.data

import com.budgett.app.data.firebase.LegacyMappers
import com.budgett.app.domain.*
import java.time.Instant
import org.junit.Assert.*
import org.junit.Test

class LegacyMappersTest {
    @Test fun moneyUsesMinorUnitsAndRounds() {
        assertEquals(Money(1235), Money.fromMajor(12.345))
        assertEquals(Money(-1235), Money.fromMajor(-12.345))
        assertEquals(12.35, Money(1235).toMajor(), 0.000001)
        assertNull(Money.parse("NaN"))
        assertNull(Money.parse("9999999999999999999999999999"))
    }

    @Test fun mapsExistingProfileAndAccount() {
        val profile = LegacyMappers.profile("u1", mapOf(
            "username" to "alex", "displayName" to "Alex", "email" to "a@example.com",
            "createdAt" to "2024-01-02T03:04:05.000Z",
            "stats" to mapOf("totalOwedToMe" to 12.5, "totalIOwe" to 3)
        ))
        assertEquals("u1", profile.uid)
        assertEquals(Money(1250), profile.totalOwedToMe)
        assertEquals(Instant.parse("2024-01-02T03:04:05Z"), profile.createdAt)
        val account = LegacyMappers.account("a1", mapOf("balance" to -25.5, "isDefault" to true))
        assertEquals(Money(-2550), account.balance)
        assertTrue(account.isDefault)
    }

    @Test fun mapsLegacyTransactionFallbacks() {
        val transaction = LegacyMappers.transaction("t1", mapOf(
            "amount" to -15, "date" to "2024-01-02", "participants" to listOf(
                mapOf("uid" to "u2", "amount" to 7.5)
            )
        ))
        assertEquals("expense", transaction.type)
        assertEquals("default", transaction.accountId)
        assertEquals(Money(750), transaction.participants.single().amount)
        assertEquals(Instant.parse("2024-01-02T00:00:00Z"), transaction.date)
        assertNull(LegacyDates.instant("invalid"))
    }

    @Test fun mapsLegacyContactAndSharedAmounts() {
        val contact = LegacyMappers.contactTransaction("c1", mapOf("amount" to -8.25))
        assertEquals("received", contact.type)
        assertEquals(Money(825), contact.amount)
        val shared = LegacyMappers.sharedTransaction("s1", mapOf("participantAmount" to 20))
        assertEquals(Money(2000), shared.participantAmount)
        assertNull(shared.amount)
    }
}
