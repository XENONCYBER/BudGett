package com.budgett.app.domain

import java.time.Instant
import org.junit.Assert.*
import org.junit.Test

class SettlementRulesTest {
    @Test fun paymentAndRequestRespectBalanceDirection() {
        SettlementRules.payment(-1000, 600)
        SettlementRules.request(1000, 600)
        assertThrows(IllegalArgumentException::class.java) { SettlementRules.payment(1000, 600) }
        assertThrows(IllegalArgumentException::class.java) { SettlementRules.request(-1000, 600) }
        assertThrows(IllegalArgumentException::class.java) { SettlementRules.payment(-1000, 1001) }
        assertThrows(IllegalArgumentException::class.java) { SettlementRules.request(1000, 0) }
    }
    @Test fun partialRequestCannotBeOverpaid() {
        assertEquals(400L, SettlementRules.requestRemainder(1000, 600))
        assertEquals(0L, SettlementRules.requestRemainder(1000, 1000))
        assertThrows(IllegalArgumentException::class.java) { SettlementRules.requestRemainder(1000, 1001) }
    }
    @Test fun onlyRecipientResolvesPayment() {
        assertTrue(SettlementRules.canResolve(SettlementStatus.PENDING, "r", "p", "r", true))
        assertTrue(SettlementRules.canResolve(SettlementStatus.PENDING, "r", "p", "r", false))
        assertFalse(SettlementRules.canResolve(SettlementStatus.PENDING, "p", "p", "r", false))
        assertFalse(SettlementRules.canResolve(SettlementStatus.REQUESTED, "p", "p", "r", true))
        assertTrue(SettlementRules.canResolve(SettlementStatus.REQUESTED, "r", "p", "r", false))
    }
    @Test fun expiryOnlyBlocksRequests() {
        val now = Instant.ofEpochSecond(100)
        assertTrue(SettlementRules.expired(SettlementStatus.REQUESTED, now, now))
        assertFalse(SettlementRules.expired(SettlementStatus.PENDING, now, now))
        assertFalse(SettlementRules.expired(SettlementStatus.REQUESTED, now.plusSeconds(1), now))
    }
    @Test fun expiredInboxIsArchivedAndNotUnread() {
        val item = InboxItem("id", InboxType.SETTLEMENT, "title", "message", 1, 10)
        val archived = InboxRules.archiveExpired(item, 10)
        assertTrue(archived.hidden)
        assertTrue(archived.read)
        assertEquals(InboxStatus.EXPIRED, archived.status)
        assertEquals(1, InboxRules.unread(listOf(item, archived)))
    }
}
