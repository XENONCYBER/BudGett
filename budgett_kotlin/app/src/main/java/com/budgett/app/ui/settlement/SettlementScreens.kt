package com.budgett.app.ui.settlement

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
import com.budgett.app.domain.*
import com.budgett.app.data.ledger.LedgerState
import com.budgett.app.data.people.PeopleController
import com.budgett.app.data.settlement.SettlementController
import com.budgett.app.ui.people.ObservePeople
import com.budgett.app.ui.theme.BudgettColors
import com.budgett.app.ui.theme.BudgettSpace
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.ZoneId
import java.util.UUID

private fun status(s: Settlement): SettlementStatus = SettlementStatus.parse(s.status)
private fun expires(s: Settlement) = s.expiresAt ?: s.timestamp?.plusSeconds(15 * 86400L)
private fun expired(s: Settlement) = SettlementRules.expired(status(s), expires(s), Instant.now())
private fun label(s: Settlement) = if (expired(s)) "Expired request" else s.status.replaceFirstChar { it.titlecase() }
private fun date(s: Settlement) = s.timestamp?.atZone(ZoneId.systemDefault())?.toLocalDate()?.toString() ?: "Date unavailable"
private fun input(m: Money) = java.math.BigDecimal.valueOf(m.minor, 2).toPlainString()

@Composable
fun SettlementList(controller: SettlementController, currency: DisplayCurrency, back: () -> Unit,
    open: (String) -> Unit, create: () -> Unit) {
    DisposableEffect(controller) { controller.acquire(); onDispose { controller.release() } }
    val state by controller.state.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    var history by rememberSaveable { mutableStateOf(false) }
    var older by remember { mutableStateOf(emptyList<Settlement>()) }
    var cursor by remember { mutableStateOf<com.google.firebase.firestore.DocumentSnapshot?>(null) }
    var started by remember { mutableStateOf(false) }
    var more by remember { mutableStateOf(true) }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    fun load() {
        if (loading || !more) return
        loading = true
        scope.launch {
            try {
                val page = controller.repository.page(controller.uid, cursor)
                older = (older + page.first).distinctBy { it.id }; cursor = page.second
                started = true; more = cursor != null; error = null
            } catch (e: kotlinx.coroutines.CancellationException) { throw e }
            catch (e: Exception) { error = e.message ?: "History unavailable." }
            finally { loading = false }
        }
    }
    val rows = (state.rows + older).distinctBy { it.id }.filter {
        val pending = status(it) in setOf(SettlementStatus.REQUESTED, SettlementStatus.PENDING) && !expired(it)
        pending != history
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(BudgettSpace.screen),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { TextButton(onClick = back) { Text("Back") }; Text("Settlements", style = MaterialTheme.typography.headlineLarge) }
        item {
            Row {
                FilterChip(!history, { history = false }, label = { Text("Pending") })
                Spacer(Modifier.width(8.dp))
                FilterChip(history, { history = true }, label = { Text("History") })
            }
            Button(onClick = create) { Text("New settlement") }
        }
        if (state.loading || loading) item { LinearProgressIndicator(Modifier.fillMaxWidth()) }
        (error ?: state.error)?.let { item { Text(it, color = BudgettColors.Expense); TextButton(onClick = controller::retry) { Text("Reconnect") } } }
        if (rows.isEmpty() && !state.loading) item { Text("No settlements in this view.") }
        items(rows, key = { it.id }) { s -> SettlementCard(s, currency) { open(s.id) } }
        if (more) item { OutlinedButton(enabled = !loading, onClick = { load() }) {
            Text(if (started) "Load more" else "Load full history")
        } }
    }
}

@Composable
private fun SettlementCard(s: Settlement, currency: DisplayCurrency, open: () -> Unit) {
    Surface(color = BudgettColors.Surface, shape = RoundedCornerShape(14.dp),
        modifier = Modifier.fillMaxWidth().clickable(onClick = open)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("${s.payerName} → ${s.receiverName}", style = MaterialTheme.typography.titleMedium)
            Text(formatMoney(s.amount, currency), color = BudgettColors.Accent)
            Text("${label(s)} · ${date(s)}", color = BudgettColors.SecondaryText)
        }
    }
}

@Composable
fun SettlementForm(controller: SettlementController, people: PeopleController, ledger: LedgerState,
    initialFriend: String?, requestId: String?, back: () -> Unit) {
    ObservePeople(people)
    val persons by people.state.collectAsStateWithLifecycle()
    val action by controller.action.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    val operation = rememberSaveable { UUID.randomUUID().toString() }
    var friendId by rememberSaveable { mutableStateOf(initialFriend.orEmpty()) }
    var accountId by rememberSaveable { mutableStateOf("") }
    var amount by rememberSaveable { mutableStateOf("") }
    var note by rememberSaveable { mutableStateOf("") }
    var friendMenu by remember { mutableStateOf(false) }
    var accountMenu by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var request by remember { mutableStateOf<Settlement?>(null) }
    var loaded by remember { mutableStateOf(requestId == null) }
    val friends = persons.people.filter { it.key.kind == PersonKind.FRIEND }
    val friend = friends.find { it.key.id == friendId }
    LaunchedEffect(requestId) {
        if (requestId != null) {
            try {
                request = controller.repository.get(controller.uid, requestId)
                request?.let { amount = input(it.amount) }
            }
            catch (e: kotlinx.coroutines.CancellationException) { throw e }
            catch (e: Exception) { error = e.message ?: "Request unavailable." }
            loaded = true
        }
    }
    LaunchedEffect(friend?.key, request, ledger.accounts, ledger.preferences.defaultAccountId) {
        if (friend != null && amount.isBlank()) {
            val outstanding = kotlin.math.abs(friend.balance.minor)
            val value = request?.amount?.minor?.coerceAtMost(outstanding) ?: outstanding
            amount = input(Money(value))
        }
        if (accountId.isBlank() || ledger.accounts.none { it.id == accountId })
            accountId = FinanceMath.defaultAccount(ledger.accounts, ledger.preferences.defaultAccountId)?.id.orEmpty()
    }
    val requesting = friend != null && friend.balance.minor > 0
    val validRequest = requestId == null || (request != null && request!!.payerId == controller.uid &&
        request!!.receiverId == friendId && status(request!!) == SettlementStatus.REQUESTED && !expired(request!!))
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding().padding(BudgettSpace.screen),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        TextButton(onClick = back, enabled = !action.first) { Text("Back") }
        Text("Settle up", style = MaterialTheme.typography.headlineLarge)
        if (!loaded || persons.loading) LinearProgressIndicator(Modifier.fillMaxWidth())
        Box {
            OutlinedButton(onClick = { friendMenu = true }, enabled = requestId == null) { Text(friend?.name ?: "Select friend") }
            DropdownMenu(friendMenu, { friendMenu = false }) {
                friends.forEach { p -> DropdownMenuItem(text = { Text(p.name) }, onClick = {
                    friendId = p.key.id; amount = ""; friendMenu = false
                }) }
            }
        }
        if (friend != null) Text("Outstanding · ${formatMoney(Money(kotlin.math.abs(friend.balance.minor)), ledger.preferences.currency)}")
        if (friend?.balance?.minor == 0L) Text("No outstanding balance.")
        if (requestId != null && loaded && !validRequest) Text("This request is no longer payable.", color = BudgettColors.Expense)
        if (friend != null && friend.balance.minor != 0L) {
            Text(if (requesting) "Request payment" else "Record payment")
            OutlinedTextField(amount, { amount = it }, label = { Text("Amount") }, singleLine = true,
                keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = androidx.compose.ui.text.input.KeyboardType.Decimal))
            if (!requesting) Box {
                OutlinedButton(onClick = { accountMenu = true }) {
                    Text(ledger.accounts.find { it.id == accountId }?.name ?: "Select account")
                }
                DropdownMenu(accountMenu, { accountMenu = false }) {
                    ledger.accounts.forEach { a -> DropdownMenuItem(text = {
                        Text("${a.name} · ${formatMoney(a.balance, ledger.preferences.currency)}")
                    }, onClick = { accountId = a.id; accountMenu = false }) }
                }
            }
            OutlinedTextField(note, { note = it }, label = { Text("Note (optional)") })
        }
        (error ?: action.second)?.let { Text(it, color = BudgettColors.Expense) }
        if (action.first) LinearProgressIndicator(Modifier.fillMaxWidth())
        Button(enabled = !action.first && friend != null && friend.balance.minor != 0L && loaded && validRequest &&
            (!requesting || requestId == null) && (requesting || accountId.isNotBlank()), onClick = {
            val value = Money.parse(amount)
            if (value == null || value.minor <= 0 || friend == null) error = "Enter a positive amount."
            else scope.launch {
                error = null
                if (controller.perform { controller.repository.record(controller.uid, controller.name, friend,
                    operation, value, if (requesting) null else accountId, requestId, note) }) back()
            }
        }) { Text(if (requesting) "Send request" else "Record payment") }
    }
}

@Composable
fun SettlementDetail(controller: SettlementController, ledger: LedgerState, id: String, back: () -> Unit,
    payRequest: (String, String) -> Unit) {
    DisposableEffect(controller) { controller.acquire(); onDispose { controller.release() } }
    val state by controller.state.collectAsStateWithLifecycle()
    val action by controller.action.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    var fallback by remember(id) { mutableStateOf<Settlement?>(null) }
    var loading by remember(id) { mutableStateOf(true) }
    var error by remember(id) { mutableStateOf<String?>(null) }
    var confirm by remember { mutableStateOf<Boolean?>(null) }
    LaunchedEffect(id) {
        try { fallback = controller.repository.get(controller.uid, id) }
        catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) { error = e.message ?: "Settlement unavailable." }
        loading = false
    }
    val s = state.rows.find { it.id == id } ?: fallback
    confirm?.let { accept ->
        AlertDialog(onDismissRequest = { confirm = null }, title = { Text(if (accept) "Confirm payment?" else "Reject or cancel?") },
            text = { Text(if (!accept && s?.status == "pending") "The original account debit and friendship balance will be reversed." else "Confirm this change.") },
            confirmButton = { TextButton(onClick = {
                confirm = null
                scope.launch { if (controller.perform { controller.repository.resolve(controller.uid, id, accept) }) {
                    try { fallback = controller.repository.get(controller.uid, id) }
                    catch (e: kotlinx.coroutines.CancellationException) { throw e }
                    catch (e: Exception) { error = "Refresh unavailable." }
                } }
            }) { Text("Confirm") } }, dismissButton = { TextButton(onClick = { confirm = null }) { Text("Cancel") } })
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(BudgettSpace.screen),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        TextButton(onClick = back) { Text("Back") }
        Text("Settlement detail", style = MaterialTheme.typography.headlineLarge)
        if (loading) CircularProgressIndicator()
        else if (s == null) Text(error ?: "Settlement unavailable.")
        else {
            Text("${s.payerName} → ${s.receiverName}")
            Text(formatMoney(s.amount, ledger.preferences.currency), style = MaterialTheme.typography.headlineLarge)
            Text("${label(s)} · ${date(s)}")
            s.note?.let { Text(it) }
            val status = status(s)
            if (status == SettlementStatus.REQUESTED && !expired(s) && s.payerId == controller.uid)
                Button(onClick = { payRequest(s.receiverId, s.id) }) { Text("Record payment") }
            if (status == SettlementStatus.PENDING && s.receiverId == controller.uid) {
                Button(onClick = { confirm = true }, enabled = !action.first) { Text("Confirm payment") }
                TextButton(onClick = { confirm = false }, enabled = !action.first) { Text("Reject payment") }
            }
            if (status == SettlementStatus.REQUESTED)
                TextButton(onClick = { confirm = false }, enabled = !action.first) { Text("Close request") }
            if (status == SettlementStatus.PENDING && s.payerId == controller.uid) Text("Waiting for recipient confirmation.")
        }
        action.second?.let { Text(it, color = BudgettColors.Expense) }
    }
}
