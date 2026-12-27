@file:OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)

package com.budgett.app.ui.history

import android.content.Intent
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.budgett.app.data.history.*
import com.budgett.app.data.ledger.LedgerState
import com.budgett.app.domain.*
import com.budgett.app.ui.ledger.FinanceGlyph
import com.budgett.app.ui.theme.BudgettColors
import com.budgett.app.ui.theme.BudgettSpace
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.*
import java.time.format.DateTimeFormatter
import java.util.Locale

private fun label(id: String, ledger: LedgerState) = ledger.categories.find { it.id == id }?.label
    ?: id.takeIf { it.isNotBlank() } ?: "Other"
private fun monthLabel(month: YearMonth) = month.format(DateTimeFormatter.ofPattern("MMM yyyy", Locale.getDefault()))
private fun dateLabel(day: LocalDate) = day.format(DateTimeFormatter.ofPattern("EEE, d MMM yyyy", Locale.getDefault()))
private fun amountInput(m: Money?) = m?.let { java.math.BigDecimal.valueOf(it.minor, 2).toPlainString() }.orEmpty()
private fun dateText(window: DateWindow?, start: Boolean, zone: ZoneId): String =
    (if (start) window?.start else window?.endExclusive?.minusNanos(1))?.atZone(zone)?.toLocalDate()?.toString().orEmpty()

@Composable
private fun RangeFields(from: String, to: String, setFrom: (String) -> Unit, setTo: (String) -> Unit) {
    Text("Inclusive dates", color = BudgettColors.SecondaryText)
    DateInput("Start date", from, setFrom)
    DateInput("End date", to, setTo)
}
private fun parseRange(from: String, to: String, zone: ZoneId): DateWindow =
    HistoryDates.custom(LocalDate.parse(from), LocalDate.parse(to), zone)

@Composable
private fun FilterSheet(initial: ActivityFilters, ledger: LedgerState, dismiss: () -> Unit, apply: (ActivityFilters) -> Unit) {
    val zone = ZoneId.systemDefault()
    var period by remember { mutableStateOf(initial.period) }
    var categories by remember { mutableStateOf(initial.categories) }
    var min by remember { mutableStateOf(amountInput(initial.min)) }
    var max by remember { mutableStateOf(amountInput(initial.max)) }
    var from by remember { mutableStateOf(dateText(initial.custom, true, zone)) }
    var to by remember { mutableStateOf(dateText(initial.custom, false, zone)) }
    var error by remember { mutableStateOf<String?>(null) }
    ModalBottomSheet(onDismissRequest = dismiss) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("Activity filters", style = MaterialTheme.typography.headlineLarge)
            Text("Time period")
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                TimeFilter.entries.forEach { p -> FilterChip(period == p, { period = p }, label = { Text(p.name.lowercase().replaceFirstChar { it.titlecase() }) }) }
            }
            if (period == TimeFilter.CUSTOM) RangeFields(from, to, { from = it }, { to = it })
            Text("Categories")
            ledger.categories.forEach { c ->
                Row(Modifier.fillMaxWidth().clickable { categories = if (c.id in categories) categories - c.id else categories + c.id }) {
                    Checkbox(c.id in categories, null); Text(c.label, Modifier.padding(12.dp))
                }
            }
            OutlinedTextField(min, { min = it }, label = { Text("Minimum amount") }, singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
            OutlinedTextField(max, { max = it }, label = { Text("Maximum amount") }, singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
            error?.let { Text(it, color = BudgettColors.Expense) }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                TextButton(onClick = { period = TimeFilter.ALL; categories = emptySet(); min = ""; max = ""; from = ""; to = ""; error = null }) { Text("Reset") }
                TextButton(onClick = dismiss) { Text("Cancel") }
                Button(onClick = {
                    try {
                        val lo = if (min.isBlank()) null else Money.parse(min) ?: throw IllegalArgumentException("Invalid minimum.")
                        val hi = if (max.isBlank()) null else Money.parse(max) ?: throw IllegalArgumentException("Invalid maximum.")
                        val custom = if (period == TimeFilter.CUSTOM) parseRange(from, to, zone) else null
                        val result = ActivityFilters(initial.type, period, custom, categories, lo, hi)
                        result.validate(); apply(result)
                    } catch (e: Exception) { error = e.message ?: "Enter valid dates and amounts." }
                }) { Text("Apply") }
            }
            Spacer(Modifier.height(12.dp))
        }
    }
}

@Composable
fun ActivityHistory(controller: HistoryController, ledger: LedgerState, openTransaction: (String) -> Unit,
    openSettlement: (String) -> Unit) {
    val state by controller.activity.collectAsStateWithLifecycle()
    val zone = remember { ZoneId.systemDefault() }
    var monthString by rememberSaveable { mutableStateOf(YearMonth.now(zone).toString()) }
    val month = YearMonth.parse(monthString)
    var search by rememberSaveable { mutableStateOf("") }
    var type by rememberSaveable { mutableStateOf(HistoryType.ALL) }
    // Filter state is retained when switching tabs through the navigation saved state.
    var period by rememberSaveable { mutableStateOf(TimeFilter.ALL) }
    var customFrom by rememberSaveable { mutableStateOf("") }
    var customTo by rememberSaveable { mutableStateOf("") }
    var categoryIds by rememberSaveable { mutableStateOf(arrayListOf<String>()) }
    var minText by rememberSaveable { mutableStateOf("") }
    var maxText by rememberSaveable { mutableStateOf("") }
    var sheet by remember { mutableStateOf(false) }
    var visible by rememberSaveable(monthString) { mutableIntStateOf(50) }
    val custom = runCatching { parseRange(customFrom, customTo, zone) }.getOrNull()
    val filters = ActivityFilters(type, period, custom, categoryIds.toSet(), Money.parse(minText), Money.parse(maxText))
    val now = remember(monthString) { ZonedDateTime.now(zone) }
    val window = HistoryDates.activity(month, period, custom, now)
    val filtered = remember(state.rows, filters, search, window) {
        state.rows.filter { r -> window != null &&
            (window.start == null || r.date >= window.start) && (window.endExclusive == null || r.date < window.endExclusive) &&
            filters.matches(r, search) { label(it, ledger) } }
    }
    val totals = remember(filtered) { HistoryMath.totals(filtered) }
    val dayExpenses = remember(filtered) {
        filtered.filter { it.owned && it.kind == HistoryKind.EXPENSE }.groupBy { it.date.atZone(zone).toLocalDate() }
            .mapValues { (_, rows) -> rows.sumOf { kotlin.math.abs(it.amount.minor) } }
    }
    LaunchedEffect(monthString) { controller.activity(month, force = true) }
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var savedUri by remember { mutableStateOf<android.net.Uri?>(null) }
    val exporter = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        if (uri != null) {
            if (!state.complete) Toast.makeText(context, "History is still loading.", Toast.LENGTH_SHORT).show()
            else {
                val csv = HistoryCsv.encode(filtered, { label(it, ledger) },
                    { id -> ledger.accounts.find { it.id == id }?.name ?: id }, zone)
                scope.launch {
                    val ok = withContext(Dispatchers.IO) {
                        runCatching { context.contentResolver.openOutputStream(uri)?.bufferedWriter(Charsets.UTF_8)?.use { it.write(csv) }
                            ?: error("Unable to open file.") }.isSuccess
                    }
                    if (ok) savedUri = uri else Toast.makeText(context, "Export failed. Please retry.", Toast.LENGTH_LONG).show()
                }
            }
        }
    }
    savedUri?.let { uri ->
        AlertDialog(onDismissRequest = { savedUri = null }, title = { Text("CSV saved") },
            confirmButton = { TextButton(onClick = {
                val intent = Intent(Intent.ACTION_SEND).setType("text/csv").putExtra(Intent.EXTRA_STREAM, uri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                runCatching { context.startActivity(Intent.createChooser(intent, "Share CSV")) }
                    .onFailure { Toast.makeText(context, "Sharing unavailable.", Toast.LENGTH_SHORT).show() }
                savedUri = null
            }) { Text("Share") } },
            dismissButton = { TextButton(onClick = { savedUri = null }) { Text("Done") } })
    }
    if (sheet) {
        val initial = filters
        FilterSheet(initial, ledger, { sheet = false }) { next ->
            period = next.period; categoryIds = ArrayList(next.categories)
            minText = amountInput(next.min); maxText = amountInput(next.max)
            customFrom = dateText(next.custom, true, zone); customTo = dateText(next.custom, false, zone)
            sheet = false; visible = 50
        }
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(BudgettSpace.screen),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { Text("Activity", style = MaterialTheme.typography.headlineLarge) }
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                TextButton(onClick = { monthString = month.minusMonths(1).toString(); visible = 50 }) { Text("‹") }
                Text(monthLabel(month), style = MaterialTheme.typography.titleLarge, modifier = Modifier.padding(12.dp))
                TextButton(onClick = { monthString = month.plusMonths(1).toString(); visible = 50 }, enabled = month < YearMonth.now(zone)) { Text("›") }
            }
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                (-6L..0L).forEach { offset ->
                    val candidate = YearMonth.now(zone).plusMonths(offset)
                    FilterChip(month == candidate, { monthString = candidate.toString(); visible = 50 }, label = { Text(monthLabel(candidate)) })
                }
            }
            Text("Income ${formatMoney(Money(totals.income), ledger.preferences.currency)}  ·  Expenses ${formatMoney(Money(totals.expense), ledger.preferences.currency)}",
                color = BudgettColors.SecondaryText)
            if (!state.complete) Text("Totals reflect loaded results until the month finishes loading.", color = BudgettColors.Warning)
        }
        item {
            OutlinedTextField(search, { search = it; visible = 50 }, label = { Text("Search title or category") },
                singleLine = true, modifier = Modifier.fillMaxWidth())
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                HistoryType.entries.forEach { t ->
                    FilterChip(type == t, { type = t; visible = 50 }, label = { Text(t.name.lowercase().replaceFirstChar { it.titlecase() }) })
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { sheet = true }) { Text("Filters (${filters.count})") }
                TextButton(enabled = state.complete && filtered.isNotEmpty(), onClick = {
                    exporter.launch("budgett_transactions_${month}.csv")
                }) { Text("Export CSV") }
            }
        }
        if (state.loading) item { LinearProgressIndicator(Modifier.fillMaxWidth()) }
        state.error?.let { err -> item {
            Text(err, color = BudgettColors.Expense)
            TextButton(onClick = { controller.activity(month, force = true) }) { Text("Retry") }
        } }
        if (filtered.isEmpty() && state.complete) item {
            Text("No activity matches this view.")
            TextButton(onClick = { search = ""; type = HistoryType.ALL; period = TimeFilter.ALL
                categoryIds = arrayListOf(); minText = ""; maxText = ""; customFrom = ""; customTo = "" }) { Text("Clear filters") }
        }
        val shown = filtered.take(visible)
        itemsIndexed(shown, key = { _, row -> row.key }) { index, row ->
            val day = row.date.atZone(zone).toLocalDate()
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                if (index == 0 || shown[index - 1].date.atZone(zone).toLocalDate() != day) {
                    val expense = dayExpenses[day] ?: 0L
                    Text("${dateLabel(day)} · ${formatMoney(Money(expense), ledger.preferences.currency)} expense",
                        color = BudgettColors.SecondaryText)
                }
                HistoryItem(row, ledger) { if (row.kind == HistoryKind.SETTLEMENT) openSettlement(row.id) else openTransaction(row.id) }
            }
        }
        if (filtered.size > visible) item { OutlinedButton(onClick = { visible += 50 }) { Text("Show more") } }
    }
}

@Composable
fun HistoryItem(row: HistoryRow, ledger: LedgerState, open: () -> Unit) {
    Surface(color = BudgettColors.Surface, shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth().clickable(onClick = open)) {
        Row(Modifier.padding(12.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            com.budgett.app.ui.ledger.CategoryGlyph(row.category, ledger.categories)
            Column(Modifier.weight(1f)) {
                Text(row.title, style = MaterialTheme.typography.titleMedium)
                Text(if (row.kind == HistoryKind.SETTLEMENT) "Settlement · ${row.settlementStatus.orEmpty()}" else label(row.category, ledger),
                    color = BudgettColors.SecondaryText)
                if (!row.owned && row.kind != HistoryKind.SETTLEMENT) Text("Shared with you", color = BudgettColors.SecondaryText)
                Text(formatMoney(row.amount, ledger.preferences.currency), color = when (row.kind) {
                    HistoryKind.EXPENSE -> BudgettColors.Expense
                    HistoryKind.INCOME -> BudgettColors.Income
                    HistoryKind.SETTLEMENT -> BudgettColors.Accent
                })
            }
        }
    }
}

@Composable
fun DateInput(label: String, value: String, change: (String) -> Unit) {
    val context = LocalContext.current
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedTextField(value, change, label = { Text("$label (YYYY-MM-DD)") }, singleLine = true,
            modifier = Modifier.weight(1f))
        TextButton(onClick = {
            val day = runCatching { LocalDate.parse(value) }.getOrDefault(LocalDate.now())
            android.app.DatePickerDialog(context, { _, year, month, date ->
                change(LocalDate.of(year, month + 1, date).toString())
            }, day.year, day.monthValue - 1, day.dayOfMonth).show()
        }) { Text("Calendar") }
    }
}
