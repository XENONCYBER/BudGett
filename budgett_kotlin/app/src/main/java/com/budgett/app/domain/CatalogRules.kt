package com.budgett.app.domain

object CatalogRules {
    fun validateName(name: String, id: String, categories: List<Category>) {
        require(name.isNotBlank()) { "Enter a category name." }
        require(categories.none { it.id != id && !it.archived && it.label.equals(name.trim(), true) }) {
            "A category with this name already exists."
        }
    }
    fun categoryOrDefault(id: String?, preferred: String?, categories: List<Category>): String {
        fun valid(key: String?) = categories.any { it.id == key && !it.archived }
        return when {
            valid(id) -> requireNotNull(id)
            valid(preferred) -> requireNotNull(preferred)
            else -> "other"
        }
    }
    fun accountOrDefault(id: String?, preferred: String?, accounts: List<Account>): String? =
        accounts.find { it.id == id }?.id ?: FinanceMath.defaultAccount(accounts, preferred)?.id
}
