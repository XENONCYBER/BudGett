@file:OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)

package com.budgett.app.ui.history

import android.net.Uri
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.budgett.app.data.history.HistoryController
import com.budgett.app.data.ledger.LedgerState
import com.budgett.app.domain.*
import com.budgett.app.ui.theme.BudgettColors
import com.budgett.app.ui.theme.BudgettSpace
import java.time.*
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private val chartColors = listOf(
    Color(0xFFC9AC72), Color(0xFF8DC9A3), Color(0xFF9DB8DE), Color(0xFFE59A90),
    Color(0xFFB3A1D3), Color(0xFF78BDB8), Color(0xFFD6A27D), Color(0xFF9EA5AD)
)
private fun colorAt(index: Int) = chartColors[index % chartColors.size]
private fun categoryName(id: String, ledger: LedgerState) =
    ledger.categories.find { it.id == id }?.label ?: id.ifBlank { "Other" }
private fun rangeName(range: StatsRange) = when (range) {
    StatsRange.WEEK -> "1 week"
    StatsRange.MONTH -> "1 month"
    StatsRange.THREE_MONTHS -> "3 months"
    StatsRange.SIX_MONTHS -> "6 months"
    StatsRange.YEAR -> "1 year"
    StatsRange.ALL -> "All time"
    StatsRange.CUSTOM -> "Custom"
}
fun parseWindow(start: String?, end: String?): DateWindow = DateWindow(
    start?.toLongOrNull()?.let(Instant::ofEpochMilli), end?.toLongOrNull()?.let(Instant::ofEpochMilli)
)

@Composable
private fun CustomDates(initialFrom: String, initialTo: String, dismiss: () -> Unit, apply: (String, String) -> Unit) {
    var from by remember { mutableStateOf(initialFrom) }
    var to by remember { mutableStateOf(initialTo) }
    var error by remember { mutableStateOf<String?>(null) }
    ModalBottomSheet(onDismissRequest = dismiss) {
        Column(Modifier.fillMaxWidth().padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("Custom date range", style = MaterialTheme.typography.headlineLarge)
            DateInput("Start date", from) { from = it }
            DateInput("End date", to) { to = it }
            error?.let { Text(it, color = BudgettColors.Expense) }
            Row {
                TextButton(onClick = dismiss) { Text("Cancel") }
                Button(onClick = {
                    try {
                        HistoryDates.custom(LocalDate.parse(from), LocalDate.parse(to), ZoneId.systemDefault())
                        apply(from, to)
                    } catch (e: Exception) { error = "Enter valid dates with the end on or after the start." }
                }) { Text("Apply") }
            }
            Spacer(Modifier.height(16.dp))
        }
    }
}

private data class StatsSummary(
    val rows: List<HistoryRow>, val totals: FlowTotals, val outgoing: List<CategoryTotal>,
    val incoming: List<CategoryTotal>, val months: List<Pair<YearMonth, FlowTotals>>,
)

@Composable
fun StatsScreen(controller: HistoryController, ledger: LedgerState,
    openCategory: (String, HistoryKind, DateWindow) -> Unit) {
    val state by controller.stats.collectAsStateWithLifecycle()
    var range by rememberSaveable { mutableStateOf(StatsRange.MONTH) }
    var from by rememberSaveable { mutableStateOf(LocalDate.now().minusMonths(1).toString()) }
    var to by rememberSaveable { mutableStateOf(LocalDate.now().toString()) }
    var customSheet by remember { mutableStateOf(false) }
    var history by rememberSaveable { mutableStateOf(false) }
    var incoming by rememberSaveable { mutableStateOf(false) }
    val zone = remember { ZoneId.systemDefault() }
    val window = remember(range, from, to) {
        val custom = if (range == StatsRange.CUSTOM) HistoryDates.custom(LocalDate.parse(from), LocalDate.parse(to), zone) else null
        HistoryDates.stats(range, custom, ZonedDateTime.now(zone))
    }
    LaunchedEffect(window) { controller.stats(window, force = true) }
    val summary by produceState<StatsSummary?>(null, state.rows, zone) {
        val rows = state.rows
        value = withContext(Dispatchers.Default) {
            StatsSummary(rows, HistoryMath.totals(rows), HistoryMath.categories(rows, HistoryKind.EXPENSE),
                HistoryMath.categories(rows, HistoryKind.INCOME), HistoryMath.months(rows, zone))
        }
    }
    val current = summary?.takeIf { it.rows === state.rows }
    val totals = current?.totals ?: FlowTotals(0, 0, 0)
    val kind = if (incoming) HistoryKind.INCOME else HistoryKind.EXPENSE
    val categories = if (incoming) current?.incoming.orEmpty() else current?.outgoing.orEmpty()
    val months = current?.months.orEmpty()
    fun money(value: Long) = formatMoney(Money(value), ledger.preferences.currency)
    if (customSheet) CustomDates(from, to, { customSheet = false }) { a, b ->
        from = a; to = b; range = StatsRange.CUSTOM; customSheet = false
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(BudgettSpace.screen),
        verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item { Text("Stats", style = MaterialTheme.typography.headlineLarge) }
        item {
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StatsRange.entries.forEach { r -> FilterChip(range == r, {
                    if (r == StatsRange.CUSTOM) customSheet = true else range = r
                }, label = { Text(rangeName(r)) }) }
            }
            if (range == StatsRange.CUSTOM) Text("$from – $to", color = BudgettColors.SecondaryText)
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(!history, { history = false }, label = { Text("Current") })
                FilterChip(history, { history = true }, label = { Text("History") })
                TextButton(onClick = { controller.stats(window, force = true) }) { Text("Refresh") }
            }
        }
        if (state.loading) item { LinearProgressIndicator(Modifier.fillMaxWidth()) }
        state.error?.let { item { Text(it, color = BudgettColors.Expense) } }
        if (!state.complete || current == null) item {
            Text("Values may be incomplete until the range finishes loading.", color = BudgettColors.Warning)
        }
        if (!history) {
            item {
                Surface(color = BudgettColors.Surface, shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Income  ${money(totals.income)}", color = BudgettColors.Income)
                        Text("Expenses  ${money(totals.expense)}", color = BudgettColors.Expense)
                        Text("Net  ${money(totals.net)}", style = MaterialTheme.typography.titleLarge)
                        Text("${totals.count} transactions", color = BudgettColors.SecondaryText)
                    }
                }
            }
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(!incoming, { incoming = false }, label = { Text("Outgoing") })
                    FilterChip(incoming, { incoming = true }, label = { Text("Incoming") })
                }
            }
            if (categories.isEmpty()) item { Text("No categories in this range.", color = BudgettColors.SecondaryText) }
            else {
                item {
                    val total = categories.sumOf { it.amount }
                    Canvas(Modifier.fillMaxWidth().height(190.dp)) {
                        val stroke = 28.dp.toPx()
                        val diameter = size.minDimension - stroke
                        val top = androidx.compose.ui.geometry.Offset((size.width - diameter) / 2, (size.height - diameter) / 2)
                        var angle = -90f
                        categories.forEachIndexed { index, c ->
                            val sweep = if (total == 0L) 0f else (c.amount.toDouble() / total * 360).toFloat()
                            drawArc(colorAt(index), angle, sweep, false, top,
                                androidx.compose.ui.geometry.Size(diameter, diameter), style = Stroke(stroke))
                            angle += sweep
                        }
                    }
                }
                items(categories, key = { it.id }) { c ->
                    val index = categories.indexOf(c)
                    val total = categories.sumOf { it.amount }
                    val percent = if (total == 0L) 0 else (100.0 * c.amount / total).toInt()
                    Surface(color = BudgettColors.Surface, shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth().clickable { openCategory(c.id, kind, window) }) {
                        Row(Modifier.padding(14.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            Canvas(Modifier.size(14.dp)) { drawCircle(colorAt(index)) }
                            Column(Modifier.weight(1f)) {
                                Text(categoryName(c.id, ledger))
                                Text("${c.count} transactions · $percent%", color = BudgettColors.SecondaryText)
                            }
                            Text(money(c.amount))
                        }
                    }
                }
            }
        } else {
            item { Text("Monthly history", style = MaterialTheme.typography.titleLarge) }
            if (months.isEmpty()) item { Text("No transactions in this range.") }
            val max = months.maxOfOrNull { maxOf(it.second.income, it.second.expense) } ?: 0L
            items(months, key = { it.first.toString() }) { (month, t) ->
                Surface(color = BudgettColors.Surface, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(month.format(DateTimeFormatter.ofPattern("MMMM yyyy", Locale.getDefault())),
                            style = MaterialTheme.typography.titleMedium)
                        Canvas(Modifier.fillMaxWidth().height(32.dp)) {
                            fun bar(amount: Long, y: Float, color: Color) {
                                val width = if (max == 0L) 0f else size.width * (amount.toDouble() / max).toFloat()
                                drawRect(color, androidx.compose.ui.geometry.Offset(0f, y),
                                    androidx.compose.ui.geometry.Size(width, size.height / 3))
                            }
                            bar(t.income, 0f, BudgettColors.Income)
                            bar(t.expense, size.height * 0.55f, BudgettColors.Expense)
                        }
                        Text("Income ${money(t.income)}", color = BudgettColors.Income)
                        Text("Expenses ${money(t.expense)}", color = BudgettColors.Expense)
                        Text("Net ${money(t.net)}")
                    }
                }
            }
        }
    }
}

@Composable
fun CategoryDetail(controller: HistoryController, ledger: LedgerState, category: String,
    initialKind: HistoryKind, window: DateWindow, back: () -> Unit, openTransaction: (String) -> Unit) {
    val state by controller.stats.collectAsStateWithLifecycle()
    var incoming by rememberSaveable { mutableStateOf(initialKind == HistoryKind.INCOME) }
    LaunchedEffect(window) { controller.stats(window) }
    val rows = remember(state.rows, category, incoming) {
        state.rows.filter { it.category.ifBlank { "other" } == category &&
            it.kind == (if (incoming) HistoryKind.INCOME else HistoryKind.EXPENSE) }
    }
    val zone = ZoneId.systemDefault()
    val total = rows.sumOf { kotlin.math.abs(it.amount.minor) }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(BudgettSpace.screen),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            TextButton(onClick = back) { Text("Back") }
            Text(categoryName(category, ledger), style = MaterialTheme.typography.headlineLarge)
            Row {
                FilterChip(!incoming, { incoming = false }, label = { Text("Outgoing") })
                Spacer(Modifier.width(8.dp))
                FilterChip(incoming, { incoming = true }, label = { Text("Incoming") })
            }
            Text("${formatMoney(Money(total), ledger.preferences.currency)} · ${rows.size} transactions")
            if (!state.complete) Text("Values may be incomplete.", color = BudgettColors.Warning)
            state.error?.let { Text(it, color = BudgettColors.Expense)
                TextButton(onClick = { controller.stats(window, force = true) }) { Text("Retry") } }
        }
        itemsIndexed(rows, key = { _, row -> row.key }) { index, row ->
            val day = row.date.atZone(zone).toLocalDate()
            if (index == 0 || rows[index - 1].date.atZone(zone).toLocalDate() != day)
                Text(day.toString(), color = BudgettColors.SecondaryText)
            HistoryItem(row, ledger) { openTransaction(row.id) }
        }
        if (rows.isEmpty() && state.complete) item { Text("No transactions in this category.") }
    }
}

@Composable
fun SettlementHistoryDetail(controller: HistoryController, ledger: LedgerState, id: String, back: () -> Unit) {
    var row by remember(id) { mutableStateOf<HistoryRow?>(null) }
    var error by remember(id) { mutableStateOf<String?>(null) }
    var loaded by remember(id) { mutableStateOf(false) }
    LaunchedEffect(id) {
        try { row = controller.repository.settlement(controller.uid, id) }
        catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) { error = e.message ?: "Unable to load settlement." }
        loaded = true
    }
    Column(Modifier.fillMaxSize().padding(BudgettSpace.screen), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        TextButton(onClick = back) { Text("Back") }
        Text("Settlement", style = MaterialTheme.typography.headlineLarge)
        if (!loaded) CircularProgressIndicator()
        else if (error != null) Text(error!!, color = BudgettColors.Expense)
        else row?.let {
            Text(it.title)
            Text(formatMoney(it.amount, ledger.preferences.currency))
            Text(it.date.atZone(ZoneId.systemDefault()).toLocalDate().toString())
            Text("Status · ${it.settlementStatus.orEmpty()}")
            Text("Settlement actions will be available in Phase 6.", color = BudgettColors.SecondaryText)
        } ?: Text("Settlement unavailable.")
    }
}
