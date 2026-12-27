@file:OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)

package com.budgett.app.ui.people

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.budgett.app.data.people.PeopleController
import com.budgett.app.domain.*
import com.budgett.app.ui.theme.BudgettColors

@Composable
fun SplitSheet(controller: PeopleController, total: Money?, currency: DisplayCurrency,
    initial: List<String>, initialAmounts: List<String>, initialEqual: Boolean,
    dismiss: () -> Unit, confirm: (List<String>, List<String>, Boolean) -> Unit) {
    ObservePeople(controller)
    val state by controller.state.collectAsStateWithLifecycle()
    var selected by remember { mutableStateOf(initial) }
    var amounts by remember { mutableStateOf(initial.zip(initialAmounts).toMap()) }
    var equal by remember { mutableStateOf(initialEqual) }
    var search by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    fun split(): ExpenseSplit {
        val value = total ?: throw IllegalArgumentException("Enter an expense amount first.")
        val people = selected.map { key -> state.people.find { it.key.stable == key }
            ?: throw IllegalArgumentException("A selected person is unavailable.") }
        return if (equal) ExpenseSplit.equal(value, people)
        else ExpenseSplit.exact(value, people.map { p ->
            SplitShare(p, Money.parse(amounts[p.key.stable].orEmpty()) ?: throw IllegalArgumentException("Enter every share."))
        })
    }
    val preview = runCatching { split() }.getOrNull()
    ModalBottomSheet(onDismissRequest = dismiss) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Split expense", style = MaterialTheme.typography.headlineLarge)
            Row {
                FilterChip(equal, { equal = true; error = null }, label = { Text("Equal") })
                Spacer(Modifier.width(8.dp))
                FilterChip(!equal, { equal = false; error = null }, label = { Text("Exact") })
            }
            OutlinedTextField(search, { search = it }, label = { Text("Search friends and contacts") }, singleLine = true)
            if (state.loading) LinearProgressIndicator(Modifier.fillMaxWidth())
            state.error?.let { Text(it, color = BudgettColors.Expense) }
            PersonKind.entries.forEach { kind ->
                Text(if (kind == PersonKind.FRIEND) "Friends" else "Contacts", style = MaterialTheme.typography.titleMedium)
                state.people.filter { it.key.kind == kind && (it.name.contains(search, true) || it.username.contains(search, true)) }
                    .forEach { p ->
                        val key = p.key.stable
                        Row(Modifier.fillMaxWidth().clickable {
                            selected = if (key in selected) selected - key else selected + key
                        }) {
                            Checkbox(key in selected, null)
                            Text(p.name, Modifier.padding(10.dp))
                        }
                    }
            }
            if (!equal) selected.forEach { key ->
                val person = state.people.find { it.key.stable == key }
                OutlinedTextField(amounts[key].orEmpty(), { amounts = amounts + (key to it) },
                    label = { Text(person?.name ?: key) }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
            }
            Text("Total · ${total?.let { formatMoney(it, currency) } ?: "—"}")
            preview?.let {
                Text("Others · ${formatMoney(Money(it.shares.sumOf { s -> s.amount.minor }), currency)}")
                Text("Your share · ${formatMoney(it.own, currency)}", color = BudgettColors.Accent)
            }
            error?.let { Text(it, color = BudgettColors.Expense) }
            Row {
                TextButton(onClick = dismiss) { Text("Cancel") }
                Button(onClick = {
                    try {
                        split()
                        val values = selected.map { amounts[it].orEmpty() }
                        confirm(selected, values, equal)
                    } catch (e: Exception) { error = e.message ?: "Invalid split." }
                }) { Text("Done") }
            }
            Spacer(Modifier.height(16.dp))
        }
    }
}

fun resolveSplit(total: Money, people: List<Person>, keys: List<String>, amounts: List<String>, equal: Boolean): ExpenseSplit {
    val selected = keys.map { key -> people.find { it.key.stable == key }
        ?: throw IllegalArgumentException("A selected person is unavailable.") }
    return if (equal) ExpenseSplit.equal(total, selected) else ExpenseSplit.exact(total,
        selected.mapIndexed { index, p -> SplitShare(p, Money.parse(amounts.getOrNull(index).orEmpty())
            ?: throw IllegalArgumentException("Enter every share.")) })
}
