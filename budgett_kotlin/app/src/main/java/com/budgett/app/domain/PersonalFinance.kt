package com.budgett.app.domain

import java.time.Instant
import java.time.YearMonth
import java.time.ZoneId
import java.text.NumberFormat
import java.util.Currency
import java.util.Locale

enum class AccountType(val label: String, val icon: String) {
    CASH("Cash", "cash"), UPI("UPI", "qrcode-scan"), BANK("Bank", "bank"), CUSTOM("Other", "wallet");
    val wire: String get() = name.lowercase(Locale.ROOT)
    companion object { fun from(value: String) = entries.find { it.wire == value } ?: CUSTOM }
}

data class Category(val id: String, val label: String, val icon: String = "other", val color: String = "#C9AC72", val archived: Boolean = false, val createdAt: String? = null)
val builtInCategories = listOf(
    Category("food", "Food & Drinks"), Category("transport", "Transport"),
    Category("shopping", "Shopping"), Category("education", "Education"),
    Category("groceries", "Groceries"), Category("entertainment", "Entertainment"),
    Category("utilities", "Utilities"), Category("health", "Health"),
    Category("subscriptions", "Subscriptions"), Category("travel", "Travel"),
    Category("rent", "Rent"), Category("other", "Other")
)

enum class EntryType { EXPENSE, INCOME;
    val wire get() = name.lowercase(Locale.ROOT)
    fun signed(amount: Money): Money {
        require(amount.minor > 0) { "Enter an amount greater than zero." }
        return if (this == EXPENSE) Money(-amount.minor) else amount
    }
}

data class PersonalDraft(
    val title: String, val amount: Money, val type: EntryType, val category: String,
    val accountId: String, val note: String = "", val date: Instant = Instant.now()
) {
    fun validate() {
        require(title.trim().isNotEmpty()) { "Enter a title." }
        require(amount.minor > 0) { "Enter an amount greater than zero." }
        require(accountId.isNotBlank()) { "Select an account." }
        require(category.isNotBlank()) { "Select a category." }
    }
}

data class AccountDraft(val name: String, val type: AccountType, val balance: Money,
    val icon: String = type.icon, val color: String = "#A6D48E") {
    fun validate() { require(name.trim().isNotEmpty()) { "Enter an account name." } }
}

object FinanceMath {
    fun deltas(oldAccount: String?, oldAmount: Money, newAccount: String?, newAmount: Money): Map<String, Money> {
        val result = linkedMapOf<String, Long>()
        fun add(id: String?, value: Long) {
            if (id != null) result[id] = Math.addExact(result[id] ?: 0L, value)
        }
        if (oldAccount != null) add(oldAccount, Math.negateExact(oldAmount.minor))
        add(newAccount, newAmount.minor)
        return result.filterValues { it != 0L }.mapValues { Money(it.value) }
    }
    fun defaultAccount(accounts: List<Account>, preferred: String?): Account? =
        accounts.firstOrNull { it.id == preferred } ?: accounts.firstOrNull { it.isDefault }
        ?: accounts.sortedBy { it.id }.firstOrNull()

    fun monthBounds(month: YearMonth, zone: ZoneId): Pair<Instant, Instant> =
        month.atDay(1).atStartOfDay(zone).toInstant() to month.plusMonths(1).atDay(1).atStartOfDay(zone).toInstant()
}

fun formatMoney(money: Money, currency: DisplayCurrency): String {
    val locale = when (currency) {
        DisplayCurrency.INR -> Locale.forLanguageTag("en-IN")
        DisplayCurrency.USD -> Locale.US
        DisplayCurrency.EUR -> Locale.GERMANY
        DisplayCurrency.GBP -> Locale.UK
    }
    return NumberFormat.getCurrencyInstance(locale).apply {
        this.currency = Currency.getInstance(currency.name)
        minimumFractionDigits = 0
        maximumFractionDigits = 2
    }.format(java.math.BigDecimal.valueOf(money.minor, 2))
}
