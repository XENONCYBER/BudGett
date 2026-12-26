package com.budgett.app.domain

import org.junit.Assert.*
import org.junit.Test

class CatalogRulesTest {
    @Test fun namesAreUniqueIgnoringCaseAndWhitespace() {
        val categories = listOf(Category("a", "Coffee"), Category("b", "Old", archived = true))
        assertThrows(IllegalArgumentException::class.java) { CatalogRules.validateName(" coffee ", "new", categories) }
        CatalogRules.validateName("Coffee", "a", categories)
        CatalogRules.validateName("Old", "new", categories)
    }
    @Test fun archivedCategoriesFallBackWithoutLosingTheirLabels() {
        val categories = listOf(Category("old", "Old", archived = true), Category("food", "Food"))
        assertEquals("food", CatalogRules.categoryOrDefault("old", "food", categories))
        assertEquals("other", CatalogRules.categoryOrDefault("old", null, categories))
        assertEquals("Old", categories.first().label)
    }
}
