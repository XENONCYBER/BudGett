@file:OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class, androidx.compose.foundation.ExperimentalFoundationApi::class)

package com.budgett.app.ui.people

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.budgett.app.data.people.*
import com.budgett.app.domain.*
import com.budgett.app.ui.theme.BudgettColors
import com.budgett.app.ui.theme.BudgettSpace
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.flow.collect
import java.util.UUID

@Composable
fun ObservePeople(controller: PeopleController) {
    DisposableEffect(controller) {
        controller.acquire()
        onDispose { controller.release() }
    }
}

private fun balanceLabel(balance: Money, currency: DisplayCurrency): String = when {
    balance.minor > 0 -> "They owe you ${formatMoney(balance, currency)}"
    balance.minor < 0 -> "You owe ${formatMoney(Money(-balance.minor), currency)}"
    else -> "Settled"
}
@Composable
private fun PersonCard(person: Person, currency: DisplayCurrency, selected: Boolean, selectMode: Boolean,
    click: () -> Unit, longClick: () -> Unit) {
    Surface(color = if (selected) BudgettColors.Raised else BudgettColors.Surface,
        shape = RoundedCornerShape(14.dp), modifier = Modifier.fillMaxWidth().combinedClickable(onClick = click, onLongClick = longClick)) {
        Row(Modifier.padding(16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            if (selectMode) Checkbox(selected, { click() })
            Column(Modifier.weight(1f)) {
                Text(person.name, style = MaterialTheme.typography.titleMedium)
                Text(if (person.key.kind == PersonKind.FRIEND) "@${person.username} · Friend" else "Contact",
                    color = BudgettColors.SecondaryText)
                Text(balanceLabel(person.balance, currency), color = when {
                    person.balance.minor > 0 -> BudgettColors.Income
                    person.balance.minor < 0 -> BudgettColors.Expense
                    else -> BudgettColors.SecondaryText
                })
            }
        }
    }
}

@Composable
fun PeopleScreen(controller: PeopleController, currency: DisplayCurrency, open: (PersonKey) -> Unit,
    addContact: () -> Unit, editContact: (String) -> Unit, initialTab: String = "All") {
    ObservePeople(controller)
    val state by controller.state.collectAsStateWithLifecycle()
    val action by controller.action.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    var tab by rememberSaveable { mutableStateOf(initialTab) }
    var query by rememberSaveable { mutableStateOf("") }
    var selected by remember { mutableStateOf(setOf<PersonKey>()) }
    var confirm by remember { mutableStateOf(false) }
    var results by remember { mutableStateOf(emptyList<Person>()) }
    var searchError by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(query) {
        results = emptyList(); searchError = null
        if (query.trim().length >= 2) {
            delay(350)
            try { results = controller.repository.search(controller.uid, query) }
            catch (e: kotlinx.coroutines.CancellationException) { throw e }
            catch (e: Exception) { searchError = "User search unavailable." }
        }
    }
    val visible = state.people.filter {
        (tab == "All" || tab == "Friends" && it.key.kind == PersonKind.FRIEND ||
            tab == "Contacts" && it.key.kind == PersonKind.CONTACT) &&
            (query.isBlank() || it.name.contains(query, true) || it.username.contains(query, true))
    }
    if (confirm) AlertDialog(onDismissRequest = { confirm = false }, title = { Text("Remove selected people?") },
        text = { Text("Only people with settled balances and no linked history can be removed.") },
        confirmButton = { TextButton(onClick = {
            confirm = false
            scope.launch {
                val chosen = state.people.filter { it.key in selected }
                val ok = controller.perform {
                    var removed = 0
                    try {
                        chosen.forEach { controller.repository.remove(controller.uid, it); removed++ }
                    } catch (e: kotlinx.coroutines.CancellationException) { throw e }
                    catch (e: Exception) { throw IllegalStateException("$removed removed. ${e.message ?: "Remaining people could not be removed."}") }
                }
                if (ok) selected = emptySet()
            }
        }) { Text("Remove") } }, dismissButton = { TextButton(onClick = { confirm = false }) { Text("Cancel") } })
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(BudgettSpace.screen),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { Text("People", style = MaterialTheme.typography.headlineLarge) }
        item {
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("All", "Friends", "Contacts", "Requests").forEach {
                    FilterChip(tab == it, { tab = it; selected = emptySet() }, label = { Text(it) })
                }
            }
            OutlinedTextField(query, { query = it }, label = { Text("Search people or usernames") }, singleLine = true,
                modifier = Modifier.fillMaxWidth())
        }
        if (action.busy) item { LinearProgressIndicator(Modifier.fillMaxWidth()) }
        action.message?.let { item { Text(it, color = BudgettColors.Expense); TextButton(onClick = controller::clear) { Text("Dismiss") } } }
        state.error?.let { item { Text(it, color = BudgettColors.Expense); TextButton(onClick = controller::retry) { Text("Retry") } } }
        if (state.cached) item { Text("Showing cached people", color = BudgettColors.Warning) }
        if (selected.isNotEmpty()) item {
            Row {
                TextButton(onClick = { selected = emptySet() }) { Text("Cancel selection") }
                TextButton(onClick = { confirm = true }) { Text("Remove (${selected.size})") }
            }
        } else if (tab != "Requests") item { Button(onClick = addContact) { Text("Add contact") } }
        if (state.loading) item { CircularProgressIndicator() }
        if (tab != "Requests") {
            items(visible, key = { it.key.stable }) { p ->
                fun toggle() { selected = if (p.key in selected) selected - p.key else selected + p.key }
                PersonCard(p, currency, p.key in selected, selected.isNotEmpty(),
                    { if (selected.isEmpty()) open(p.key) else toggle() }, { toggle() })
            }
            if (visible.isEmpty() && !state.loading) item { Text("No matching people.", color = BudgettColors.SecondaryText) }
        }
        if (tab == "All" || tab == "Requests") {
            item { Text("Requests", style = MaterialTheme.typography.titleLarge) }
            val requests = state.requests.filter { query.isBlank() || it.fromDisplayName.contains(query, true) || it.toUsername.orEmpty().contains(query, true) }
            if (requests.isEmpty()) item { Text("No pending requests.", color = BudgettColors.SecondaryText) }
            items(requests, key = { it.id }) { r ->
                Surface(color = BudgettColors.Surface, shape = RoundedCornerShape(14.dp)) {
                    Column(Modifier.fillMaxWidth().padding(14.dp)) {
                        Text(if (r.toUid == controller.uid) "${r.fromDisplayName} (@${r.fromUsername})" else "To @${r.toUsername}")
                        if (r.toUid == controller.uid) Row {
                            TextButton(enabled = !action.busy, onClick = { scope.launch { controller.perform { controller.repository.respond(controller.uid, r, true) } } }) { Text("Accept") }
                            TextButton(enabled = !action.busy, onClick = { scope.launch { controller.perform { controller.repository.respond(controller.uid, r, false) } } }) { Text("Reject") }
                        } else Text("Pending", color = BudgettColors.Warning)
                    }
                }
            }
        }
        if (tab == "All" || tab == "Friends") {
            searchError?.let { item { Text(it, color = BudgettColors.Expense) } }
            items(results, key = { "search:" + it.key.id }) { p ->
                val existing = state.people.any { it.key == p.key }
                val pending = state.requests.any { it.fromUid == p.key.id || it.toUid == p.key.id }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("${p.name} · @${p.username}", Modifier.padding(8.dp))
                    TextButton(enabled = !existing && !pending && !action.busy, onClick = {
                        scope.launch { controller.perform { controller.repository.request(controller.uid, controller.username, controller.name, p) } }
                    }) { Text(if (existing) "Friend" else if (pending) "Pending" else "Request") }
                }
            }
        }
    }
}

@Composable
fun ContactForm(controller: PeopleController, id: String?, back: () -> Unit) {
    ObservePeople(controller)
    val state by controller.state.collectAsStateWithLifecycle()
    val action by controller.action.collectAsStateWithLifecycle()
    val original = state.people.find { it.key == PersonKey(PersonKind.CONTACT, id.orEmpty()) }
    val contactId = rememberSaveable { id ?: UUID.randomUUID().toString() }
    var name by rememberSaveable(contactId, original?.key?.id) { mutableStateOf(original?.name.orEmpty()) }
    var phone by rememberSaveable(contactId, original?.key?.id) { mutableStateOf(original?.phone.orEmpty()) }
    var email by rememberSaveable(contactId, original?.key?.id) { mutableStateOf(original?.email.orEmpty()) }
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding().padding(BudgettSpace.screen),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        TextButton(onClick = back, enabled = !action.busy) { Text("Back") }
        Text(if (id == null) "Add contact" else "Edit contact", style = MaterialTheme.typography.headlineLarge)
        if (id != null && state.loading) CircularProgressIndicator()
        else if (id != null && original == null) Text("Contact unavailable.")
        else {
            OutlinedTextField(name, { name = it }, label = { Text("Name") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(phone, { phone = it }, label = { Text("Phone (optional)") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(email, { email = it }, label = { Text("Email (optional)") }, modifier = Modifier.fillMaxWidth())
            action.message?.let { Text(it, color = BudgettColors.Expense) }
            Button(enabled = !action.busy, onClick = { scope.launch {
                if (controller.perform { controller.repository.saveContact(controller.uid, contactId, name, phone, email, id == null) }) back()
            } }) { Text("Save contact") }
        }
    }
}

@Composable
fun PersonDetail(controller: PeopleController, key: PersonKey, currency: DisplayCurrency, back: () -> Unit,
    editContact: () -> Unit, settleFriend: () -> Unit) {
    ObservePeople(controller)
    val state by controller.state.collectAsStateWithLifecycle()
    val action by controller.action.collectAsStateWithLifecycle()
    val person = state.people.find { it.key == key }
    val scope = rememberCoroutineScope()
    var entries by remember(key) { mutableStateOf(emptyList<PersonEntry>()) }
    var cursor by remember(key) { mutableStateOf<com.google.firebase.firestore.DocumentSnapshot?>(null) }
    var error by remember(key) { mutableStateOf<String?>(null) }
    var loading by remember(key) { mutableStateOf(false) }
    var revision by remember { mutableIntStateOf(0) }
    var history by rememberSaveable { mutableStateOf(false) }
    var selected by remember { mutableStateOf(setOf<String>()) }
    var confirm by remember { mutableStateOf<PeopleRepository.Change?>(null) }
    var editEntry by remember { mutableStateOf<PersonEntry?>(null) }
    var linkedEntry by remember { mutableStateOf<PersonEntry?>(null) }
    var addEntry by remember { mutableStateOf(false) }
    var settleContact by remember { mutableStateOf(false) }
    LaunchedEffect(key) {
        try { controller.repository.entryChanges(controller.uid, key).collect { revision++ } }
        catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) { error = e.message ?: "Live history updates unavailable." }
    }
    LaunchedEffect(key, revision, person?.balance) {
        if (person == null) return@LaunchedEffect
        loading = true; error = null
        try {
            val page = controller.repository.entries(controller.uid, key)
            entries = page.entries; cursor = page.next
        } catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) { error = e.message ?: "History unavailable." }
        finally { loading = false }
    }
    if (confirm != null && person != null) {
        val change = confirm!!
        AlertDialog(onDismissRequest = { confirm = null }, title = { Text("${change.name.lowercase().replaceFirstChar { it.titlecase() }} selected entries?") },
            text = { Text("Balances will be updated for the selected entries.") },
            confirmButton = { TextButton(onClick = {
                confirm = null
                scope.launch {
                    if (controller.perform { controller.repository.changeEntries(controller.uid, person, selected.toList(), change) }) {
                        selected = emptySet(); revision++
                    }
                }
            }) { Text("Confirm") } }, dismissButton = { TextButton(onClick = { confirm = null }) { Text("Cancel") } })
    }
    if (addEntry && person != null) EntryEditor(controller, person, null, { addEntry = false }) {
        addEntry = false; revision++
    }
    editEntry?.let { e -> if (person != null) EntryEditor(controller, person, e, { editEntry = null }) {
        editEntry = null; revision++
    } }
    linkedEntry?.let { e -> if (person != null) LinkedShareEditor(controller, person, e, { linkedEntry = null }) {
        linkedEntry = null; revision++
    } }
    if (settleContact && person != null) ContactSettlement(controller, person, currency, { settleContact = false }) {
        settleContact = false; revision++
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(BudgettSpace.screen),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { TextButton(onClick = back) { Text("Back") } }
        if (person == null) item { Text(if (state.loading) "Loading person…" else "Person unavailable.") }
        else {
            item {
                Text(person.name, style = MaterialTheme.typography.headlineLarge)
                Text(balanceLabel(person.balance, currency), color = BudgettColors.Accent)
                if (key.kind == PersonKind.CONTACT) Row {
                    TextButton(onClick = editContact) { Text("Edit contact") }
                    TextButton(onClick = { addEntry = true }) { Text("Add entry") }
                }
                if (person.balance.minor != 0L) OutlinedButton(onClick = {
                    if (key.kind == PersonKind.CONTACT) settleContact = true else settleFriend()
                }) { Text("Settle up") }
            }
            item {
                Row {
                    FilterChip(!history, { history = false; selected = emptySet() }, label = { Text("Active") })
                    Spacer(Modifier.width(8.dp))
                    FilterChip(history, { history = true; selected = emptySet() }, label = { Text("History") })
                    TextButton(onClick = { revision++ }) { Text("Refresh") }
                }
            }
            action.message?.let { item { Text(it, color = BudgettColors.Expense); TextButton(onClick = controller::clear) { Text("Dismiss") } } }
            error?.let { item { Text(it, color = BudgettColors.Expense) } }
            if (loading || action.busy) item { LinearProgressIndicator(Modifier.fillMaxWidth()) }
            if (selected.isNotEmpty()) item {
                Row(Modifier.horizontalScroll(rememberScrollState())) {
                    TextButton(onClick = { selected = emptySet() }) { Text("Cancel") }
                    TextButton(onClick = { confirm = if (history) PeopleRepository.Change.RESTORE else PeopleRepository.Change.SETTLE }) {
                        Text(if (history) "Restore" else "Settle")
                    }
                    TextButton(onClick = { confirm = PeopleRepository.Change.DELETE }) { Text("Delete") }
                }
            }
            val shown = entries.filter { it.settled == history }
            if (shown.isEmpty() && !loading) item { Text("No entries in this view.", color = BudgettColors.SecondaryText) }
            items(shown, key = { it.id }) { e ->
                fun toggle() { selected = if (e.id in selected) selected - e.id else selected + e.id }
                Surface(color = if (e.id in selected) BudgettColors.Raised else BudgettColors.Surface,
                    shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth().combinedClickable(
                        onClick = {
                            if (!e.settlementRecord) {
                                if (selected.isNotEmpty()) toggle()
                                else if (key.kind == PersonKind.CONTACT || e.creator == controller.uid) {
                                    if (e.linkedId != null && !e.settled) linkedEntry = e
                                    else if (e.linkedId == null) editEntry = e
                                }
                            }
                        },
                        onLongClick = { if (!e.settlementRecord) toggle() })) {
                    Column(Modifier.padding(14.dp)) {
                        Text(e.title, style = MaterialTheme.typography.titleMedium)
                        Text("${e.direction} · ${formatMoney(e.amount, currency)} · ${e.status}")
                        e.date?.let { Text(it.atZone(java.time.ZoneId.systemDefault()).toLocalDate().toString(), color = BudgettColors.SecondaryText) }
                        if (e.linkedId != null) Text("Linked to original expense", color = BudgettColors.SecondaryText)
                        if (e.settlementRecord) Text("Settlement record", color = BudgettColors.SecondaryText)
                        if (key.kind == PersonKind.FRIEND && e.creator != controller.uid && e.status == "pending")
                            TextButton(onClick = { scope.launch {
                                if (controller.perform { controller.repository.changeEntries(controller.uid, person, listOf(e.id), PeopleRepository.Change.APPROVE) }) revision++
                            } }) { Text("Approve") }
                    }
                }
            }
            if (cursor != null) item {
                OutlinedButton(enabled = !loading, onClick = {
                    val next = cursor
                    scope.launch {
                        loading = true
                        try {
                            val page = controller.repository.entries(controller.uid, key, next)
                            entries = (entries + page.entries).distinctBy { it.id }; cursor = page.next; error = null
                        } catch (e: kotlinx.coroutines.CancellationException) { throw e }
                        catch (e: Exception) { error = e.message }
                        finally { loading = false }
                    }
                }) { Text("Load more") }
            }
        }
    }
}

@Composable
private fun EntryEditor(controller: PeopleController, person: Person, entry: PersonEntry?,
    dismiss: () -> Unit, saved: () -> Unit) {
    val scope = rememberCoroutineScope()
    val action by controller.action.collectAsStateWithLifecycle()
    val operation = rememberSaveable { UUID.randomUUID().toString() }
    var title by rememberSaveable { mutableStateOf(entry?.title.orEmpty()) }
    var note by rememberSaveable { mutableStateOf(entry?.note.orEmpty()) }
    var amount by rememberSaveable { mutableStateOf(entry?.amount?.let {
        java.math.BigDecimal.valueOf(it.minor, 2).toPlainString()
    }.orEmpty()) }
    var direction by rememberSaveable { mutableStateOf(entry?.direction ?: "gave") }
    var error by remember { mutableStateOf<String?>(null) }
    AlertDialog(onDismissRequest = { if (!action.busy) dismiss() },
        title = { Text(if (entry == null) "Add contact entry" else "Edit entry") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (person.key.kind == PersonKind.CONTACT) Row {
                    listOf("gave", "received").forEach { d ->
                        FilterChip(direction == d, { direction = d }, label = { Text(d.replaceFirstChar { it.titlecase() }) })
                    }
                }
                OutlinedTextField(title, { title = it }, label = { Text("Description") })
                OutlinedTextField(amount, { amount = it }, label = { Text("Amount") },
                    keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(
                        keyboardType = androidx.compose.ui.text.input.KeyboardType.Decimal))
                OutlinedTextField(note, { note = it }, label = { Text("Note") })
                error?.let { Text(it, color = BudgettColors.Expense) }
                action.message?.let { Text(it, color = BudgettColors.Expense) }
            }
        }, confirmButton = {
            TextButton(enabled = !action.busy, onClick = {
                val value = Money.parse(amount)
                if (title.isBlank() || value == null || value.minor <= 0) error = "Enter a description and positive amount."
                else scope.launch {
                    val ok = controller.perform {
                        if (entry == null) controller.repository.addContactEntry(controller.uid, person.key.id, operation,
                            direction, value, title, note)
                        else controller.repository.changeEntries(controller.uid, person, listOf(entry.id),
                            PeopleRepository.Change.EDIT, direction, value, title, note)
                    }
                    if (ok) saved()
                }
            }) { Text("Save") }
        }, dismissButton = { TextButton(onClick = dismiss, enabled = !action.busy) { Text("Cancel") } })
}

@Composable
private fun ContactSettlement(controller: PeopleController, person: Person, currency: DisplayCurrency,
    dismiss: () -> Unit, saved: () -> Unit) {
    val scope = rememberCoroutineScope()
    val action by controller.action.collectAsStateWithLifecycle()
    val operation = rememberSaveable { UUID.randomUUID().toString() }
    var amount by rememberSaveable { mutableStateOf(java.math.BigDecimal.valueOf(
        kotlin.math.abs(person.balance.minor), 2).toPlainString()) }
    var error by remember { mutableStateOf<String?>(null) }
    AlertDialog(onDismissRequest = { if (!action.busy) dismiss() }, title = { Text("Settle contact balance") },
        text = { Column {
            Text(balanceLabel(person.balance, currency))
            Text("Records an offsetting entry. Matching entries can be settled together to move them to history.",
                color = BudgettColors.SecondaryText)
            OutlinedTextField(amount, { amount = it }, label = { Text("Amount") })
            error?.let { Text(it, color = BudgettColors.Expense) }
            action.message?.let { Text(it, color = BudgettColors.Expense) }
        } }, confirmButton = {
            TextButton(enabled = !action.busy, onClick = {
                val value = Money.parse(amount)
                if (value == null || value.minor <= 0 || value.minor > kotlin.math.abs(person.balance.minor))
                    error = "Enter an amount within the outstanding balance."
                else scope.launch {
                    if (controller.perform { controller.repository.settleContact(controller.uid, person.key.id, operation, value) }) saved()
                }
            }) { Text("Confirm") }
        }, dismissButton = { TextButton(onClick = dismiss, enabled = !action.busy) { Text("Cancel") } })
}

@Composable
private fun LinkedShareEditor(controller: PeopleController, person: Person, entry: PersonEntry,
    dismiss: () -> Unit, saved: () -> Unit) {
    val scope = rememberCoroutineScope()
    val action by controller.action.collectAsStateWithLifecycle()
    val operation = rememberSaveable { UUID.randomUUID().toString() }
    var amount by rememberSaveable { mutableStateOf(java.math.BigDecimal.valueOf(entry.amount.minor, 2).toPlainString()) }
    var error by remember { mutableStateOf<String?>(null) }
    AlertDialog(onDismissRequest = { if (!action.busy) dismiss() }, title = { Text("Edit share") },
        text = { Column {
            Text("The payer's share changes by the opposite amount. The account payment stays unchanged.")
            OutlinedTextField(amount, { amount = it }, label = { Text("Share amount") })
            error?.let { Text(it, color = BudgettColors.Expense) }
            action.message?.let { Text(it, color = BudgettColors.Expense) }
        } }, confirmButton = {
            TextButton(enabled = !action.busy, onClick = {
                val value = Money.parse(amount)
                if (value == null || value.minor <= 0) error = "Enter a positive share."
                else scope.launch {
                    if (controller.perform { controller.repository.changeLinkedShare(controller.uid, person, entry, value, operation) }) saved()
                }
            }) { Text("Save") }
        }, dismissButton = { TextButton(onClick = dismiss, enabled = !action.busy) { Text("Cancel") } })
}
