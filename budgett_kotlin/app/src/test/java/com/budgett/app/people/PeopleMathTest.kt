package com.budgett.app.people

import com.budgett.app.domain.*
import org.junit.Assert.*
import org.junit.Test

class PeopleMathTest {
    private fun person(i: Int, kind: PersonKind = PersonKind.FRIEND) =
        Person(PersonKey(kind, "p$i"), "Person $i", "", Money(0))
    @Test fun equalSplitAllocatesRemainderToPayerFirst() {
        val split = ExpenseSplit.equal(Money(10000), listOf(person(1), person(2, PersonKind.CONTACT)))
        assertEquals(Money(3334), split.own)
        assertEquals(listOf(Money(3333), Money(3333)), split.shares.map { it.amount })
    }
    @Test fun exactSplitRejectsOverBudgetAndDuplicatePeople() {
        assertThrows(IllegalArgumentException::class.java) {
            ExpenseSplit.exact(Money(100), listOf(SplitShare(person(1), Money(101))))
        }
        assertThrows(IllegalArgumentException::class.java) {
            ExpenseSplit.exact(Money(100), listOf(SplitShare(person(1), Money(20)), SplitShare(person(1), Money(20))))
        }
    }
    @Test fun settlementAndRestoreAreIdempotent() {
        assertEquals(-100L, PeopleMath.transition("gave", Money(100), false, true))
        assertEquals(100L, PeopleMath.transition("gave", Money(100), true, false))
        assertEquals(0L, PeopleMath.transition("received", Money(100), true, true))
        assertEquals(-100L, PeopleMath.transition("received", Money(100), true, false))
    }
    @Test fun friendAndContactKeysRemainDistinct() {
        assertNotEquals(person(1).key, person(1, PersonKind.CONTACT).key)
    }
}
