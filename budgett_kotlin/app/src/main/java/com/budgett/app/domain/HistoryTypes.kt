package com.budgett.app.domain

import java.time.*
import java.time.format.DateTimeFormatter
import java.util.Locale

data class DateWindow(val start: Instant?, val endExclusive: Instant?) {
    init { require(start == null || endExclusive == null || start < endExclusive) }
}
enum class HistoryKind { EXPENSE, INCOME, SETTLEMENT }
enum class HistoryType { ALL, EXPENSE, INCOME, SETTLEMENT }
enum class TimeFilter { ALL, TODAY, WEEK, MONTH, YEAR, CUSTOM }
enum class StatsRange { WEEK, MONTH, THREE_MONTHS, SIX_MONTHS, YEAR, ALL, CUSTOM }

data class HistoryRow(
    val id: String, val kind: HistoryKind, val title: String, val category: String,
    val amount: Money, val date: Instant, val accountId: String? = null,
    val settlementStatus: String? = null, val owned: Boolean = false,
) {
    val key get() = if (kind == HistoryKind.SETTLEMENT) "s:$id" else "t:$id"
}

object HistoryDates {
    fun month(month: YearMonth, zone: ZoneId): DateWindow {
        val (start, end) = FinanceMath.monthBounds(month, zone)
        return DateWindow(start, end)
    }
    fun custom(from: LocalDate, to: LocalDate, zone: ZoneId): DateWindow {
        require(!to.isBefore(from)) { "End date must follow start date." }
        return DateWindow(from.atStartOfDay(zone).toInstant(), to.plusDays(1).atStartOfDay(zone).toInstant())
    }
    fun activity(month: YearMonth, filter: TimeFilter, custom: DateWindow?, now: ZonedDateTime): DateWindow? {
        val zone = now.zone
        val selected = month(month, zone)
        val day = now.toLocalDate()
        val period = when (filter) {
            TimeFilter.ALL -> return selected
            TimeFilter.TODAY -> custom(day, day, zone)
            TimeFilter.WEEK -> custom(day.minusDays(6), day, zone)
            TimeFilter.MONTH -> month(YearMonth.from(now), zone)
            TimeFilter.YEAR -> custom(day.withDayOfYear(1), day.withMonth(12).withDayOfMonth(31), zone)
            TimeFilter.CUSTOM -> custom ?: return selected
        }
        val start = maxOf(selected.start!!, period.start!!)
        val end = minOf(selected.endExclusive!!, period.endExclusive!!)
        return if (start < end) DateWindow(start, end) else null
    }
    fun stats(range: StatsRange, custom: DateWindow?, now: ZonedDateTime): DateWindow {
        if (range == StatsRange.CUSTOM && custom != null) return custom
        val start = when (range) {
            StatsRange.WEEK -> now.minusWeeks(1)
            StatsRange.MONTH -> now.minusMonths(1)
            StatsRange.THREE_MONTHS -> now.minusMonths(3)
            StatsRange.SIX_MONTHS -> now.minusMonths(6)
            StatsRange.YEAR -> now.minusYears(1)
            StatsRange.ALL, StatsRange.CUSTOM -> null
        }
        return DateWindow(start?.toInstant()?.toEpochMilli()?.let(Instant::ofEpochMilli),
            Instant.ofEpochMilli(now.toInstant().toEpochMilli() + 1))
    }
}

data class ActivityFilters(
    val type: HistoryType = HistoryType.ALL, val period: TimeFilter = TimeFilter.ALL,
    val custom: DateWindow? = null, val categories: Set<String> = emptySet(),
    val min: Money? = null, val max: Money? = null,
) {
    fun validate() {
        require(min == null || min.minor >= 0) { "Minimum must be nonnegative." }
        require(max == null || max.minor >= 0) { "Maximum must be nonnegative." }
        require(min == null || max == null || min.minor <= max.minor) { "Minimum exceeds maximum." }
        require(period != TimeFilter.CUSTOM || custom != null) { "Select a date range." }
    }
    val count get() = (if (type != HistoryType.ALL) 1 else 0) + (if (period != TimeFilter.ALL) 1 else 0) +
        categories.size + (if (min != null) 1 else 0) + (if (max != null) 1 else 0)
    fun matches(row: HistoryRow, search: String, categoryLabel: (String) -> String): Boolean {
        if (type != HistoryType.ALL && type.name != row.kind.name) return false
        if (categories.isNotEmpty() && row.kind != HistoryKind.SETTLEMENT && row.category !in categories) return false
        val magnitude = if (row.amount.minor == Long.MIN_VALUE) Long.MAX_VALUE else kotlin.math.abs(row.amount.minor)
        if (min != null && magnitude < min.minor || max != null && magnitude > max.minor) return false
        val q = search.trim().lowercase(Locale.ROOT)
        return q.isEmpty() || row.title.lowercase(Locale.ROOT).contains(q) ||
            categoryLabel(row.category).lowercase(Locale.ROOT).contains(q)
    }
}

data class FlowTotals(val income: Long, val expense: Long, val count: Int) {
    val net get() = income - expense
}
data class CategoryTotal(val id: String, val amount: Long, val count: Int)
object HistoryMath {
    fun totals(rows: List<HistoryRow>): FlowTotals {
        var income = 0L; var expense = 0L; var count = 0
        rows.filter { it.owned }.forEach {
            when (it.kind) {
                HistoryKind.INCOME -> { income = Math.addExact(income, kotlin.math.abs(it.amount.minor)); count++ }
                HistoryKind.EXPENSE -> { expense = Math.addExact(expense, kotlin.math.abs(it.amount.minor)); count++ }
                HistoryKind.SETTLEMENT -> Unit
            }
        }
        return FlowTotals(income, expense, count)
    }
    fun categories(rows: List<HistoryRow>, kind: HistoryKind): List<CategoryTotal> =
        rows.filter { it.owned && it.kind == kind }.groupBy { it.category.ifBlank { "other" } }.map { (id, entries) ->
            CategoryTotal(id, entries.sumOf { kotlin.math.abs(it.amount.minor) }, entries.size)
        }.sortedWith(compareByDescending<CategoryTotal> { it.amount }.thenBy { it.id })
    fun months(rows: List<HistoryRow>, zone: ZoneId): List<Pair<YearMonth, FlowTotals>> =
        rows.filter { it.owned && it.kind != HistoryKind.SETTLEMENT }.groupBy { YearMonth.from(it.date.atZone(zone)) }
            .map { (month, entries) -> month to totals(entries) }.sortedByDescending { it.first }
    val order = compareByDescending<HistoryRow> { it.date }.thenByDescending { it.key }
    /** Choose the next head from independently ordered source pages. */
    fun newestStream(heads: List<HistoryRow?>): Int? =
        heads.indices.filter { heads[it] != null }.minWithOrNull { a, b -> order.compare(heads[a]!!, heads[b]!!) }
}

object HistoryCsv {
    // The first five columns match the Expo export. Settlement status and account are appended.
    fun encode(rows: List<HistoryRow>, label: (String) -> String, account: (String) -> String, zone: ZoneId): String {
        fun cell(value: String): String {
            // Prevent spreadsheet applications from interpreting user text as a formula.
            val safe = if (value.trimStart().firstOrNull() in listOf('=', '+', '-', '@')) "'$value" else value
            return "\"" + safe.replace("\"", "\"\"") + "\""
        }
        val header = listOf("Date", "Title", "Category", "Type", "Amount", "Account", "Settlement status")
        val lines = rows.map { r ->
            listOf(r.date.atZone(zone).toLocalDate().format(DateTimeFormatter.ISO_LOCAL_DATE), r.title,
                if (r.kind == HistoryKind.SETTLEMENT) "Settlement" else label(r.category),
                when (r.kind) { HistoryKind.EXPENSE -> "Expense"; HistoryKind.INCOME -> "Income"; HistoryKind.SETTLEMENT -> "Settlement" },
                java.math.BigDecimal.valueOf(kotlin.math.abs(r.amount.minor), 2).toPlainString(),
                r.accountId?.let(account).orEmpty(), r.settlementStatus.orEmpty()).joinToString(",") { cell(it) }
        }
        return (listOf(header.joinToString(",") { cell(it) }) + lines).joinToString("\r\n")
    }
}
