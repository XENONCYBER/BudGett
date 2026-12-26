package com.budgett.app.navigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class BudgettDestinationTest {
    @Test fun routesAreUnique() {
        assertEquals(BudgettDestination.entries.size, BudgettDestination.entries.map { it.route }.distinct().size)
    }

    @Test fun routesResolveToTheirDestinations() {
        BudgettDestination.entries.forEach {
            assertEquals(it, BudgettDestination.fromRoute(it.route))
        }
    }

    @Test fun nonTabRoutesDoNotResolveAsTabs() {
        assertNull(BudgettDestination.fromRoute(null))
        assertNull(BudgettDestination.fromRoute(NEW_TRANSACTION_ROUTE))
    }
}
