package com.budgett.app.history

import com.budgett.app.domain.*
import java.time.*
import org.junit.Assert.*
import org.junit.Test

class HistoryTest {
    private val zone = ZoneId.of("America/New_York")
    private fun row(i: Int, kind: HistoryKind = HistoryKind.EXPENSE) = HistoryRow(
        i.toString().padStart(6, '0'), kind, "Title $i", "food",
        Money(if (kind == HistoryKind.EXPENSE) -100 else 200),
        Instant.parse("2024-01-01T00:00:00Z").plusSeconds((i / 3).toLong()), owned = true
    )
    @Test fun mergeHeadsPreservesOrderAcrossLargeStreamsAndTies() {
        val all = (0 until 12000).map { row(it) }
        val streams = (0..2).map { n -> all.filterIndexed { i, _ -> i % 3 == n }.sortedWith(HistoryMath.order) }
        val positions = IntArray(3)
        val merged = mutableListOf<HistoryRow>()
        while (true) {
            val head = streams.indices.map { streams[it].getOrNull(positions[it]) }
            val next = HistoryMath.newestStream(head) ?: break
            merged += head[next]!!
            positions[next]++
        }
        assertEquals(all.sortedWith(HistoryMath.order), merged)
    }
    @Test fun totalsExcludeSettlementsAndFiltersUseMagnitude() {
        val rows = listOf(row(1), row(2, HistoryKind.INCOME), row(3, HistoryKind.SETTLEMENT))
        assertEquals(FlowTotals(200, 100, 2), HistoryMath.totals(rows))
        assertTrue(ActivityFilters(min = Money(100), max = Money(100)).matches(rows.first(), "food") { it })
        assertFalse(ActivityFilters(type = HistoryType.INCOME).matches(rows.first(), "") { it })
        assertThrows(IllegalArgumentException::class.java) { ActivityFilters(min = Money(200), max = Money(100)).validate() }
    }
    @Test fun inclusiveCustomDatesRespectDaylightSaving() {
        val window = HistoryDates.custom(LocalDate.of(2024, 3, 10), LocalDate.of(2024, 3, 10), zone)
        assertEquals(Duration.ofHours(23), Duration.between(window.start, window.endExclusive))
        assertThrows(IllegalArgumentException::class.java) {
            HistoryDates.custom(LocalDate.of(2024, 3, 11), LocalDate.of(2024, 3, 10), zone)
        }
    }
    @Test fun csvEscapesQuotesNewlinesAndFormulaText() {
        val csv = HistoryCsv.encode(listOf(row(1).copy(title = "=SUM(\"x\")\nnext")), { it }, { it }, zone)
        assertTrue(csv.startsWith("\"Date\",\"Title\",\"Category\",\"Type\",\"Amount\""))
        assertTrue(csv.contains("'=SUM(\"\"x\"\")\nnext"))
    }
    @Test fun activityIntersectsMonthAndPeriod() {
        val now = ZonedDateTime.of(2024, 3, 10, 12, 0, 0, 0, zone)
        assertNull(HistoryDates.activity(YearMonth.of(2024, 2), TimeFilter.TODAY, null, now))
        assertNotNull(HistoryDates.activity(YearMonth.of(2024, 3), TimeFilter.WEEK, null, now))
    }
}
