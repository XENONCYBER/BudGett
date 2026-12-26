package com.budgett.app.data

import com.budgett.app.domain.*
import java.time.YearMonth
import java.time.ZoneId
import org.junit.Assert.*
import org.junit.Test

class PersonalFinanceTest {
    @Test fun expenseEditAndDeleteRestoreBalance() {
        val create = FinanceMath.deltas(null, Money(0), "a", Money(-12000))
        assertEquals(Money(-12000), create["a"])
        assertEquals(Money(-3000), FinanceMath.deltas("a", Money(-12000), "a", Money(-15000))["a"])
        assertEquals(Money(15000), FinanceMath.deltas("a", Money(-15000), null, Money(0))["a"])
    }
    @Test fun movingTransactionReversesOldAccount() {
        val deltas = FinanceMath.deltas("a", Money(-12000), "b", Money(-15000))
        assertEquals(Money(12000), deltas["a"])
        assertEquals(Money(-15000), deltas["b"])
        assertTrue(FinanceMath.deltas("a", Money(100), "a", Money(100)).isEmpty())
    }
    @Test fun defaultPrefersExistingLocalSelection() {
        fun account(id: String, default: Boolean) = Account(id, "u", id, "cash", Money(0), "cash", "", default, null)
        val accounts = listOf(account("a", true), account("b", false))
        assertEquals("b", FinanceMath.defaultAccount(accounts, "b")?.id)
        assertEquals("a", FinanceMath.defaultAccount(accounts, "missing")?.id)
        assertNull(FinanceMath.defaultAccount(emptyList(), null))
    }
    @Test fun localMonthUsesZoneBoundaries() {
        val (start, end) = FinanceMath.monthBounds(YearMonth.of(2024, 3), ZoneId.of("America/New_York"))
        assertEquals("2024-03-01T05:00:00Z", start.toString())
        assertEquals("2024-04-01T04:00:00Z", end.toString())
    }
    @Test fun validatesSignedAmounts() {
        assertEquals(Money(-123), EntryType.EXPENSE.signed(Money(123)))
        assertEquals(Money(123), EntryType.INCOME.signed(Money(123)))
        assertThrows(IllegalArgumentException::class.java) { EntryType.EXPENSE.signed(Money(0)) }
    }
}
