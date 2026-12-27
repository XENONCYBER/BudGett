package com.budgett.app.ui.ledger

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.Alignment
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.budgett.app.data.ledger.*
import com.budgett.app.data.people.PeopleController
import com.budgett.app.ui.people.ObservePeople
import com.budgett.app.ui.people.SplitSheet
import com.budgett.app.ui.people.resolveSplit
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.budgett.app.data.preferences.QuickTemplate
import com.budgett.app.domain.*
import com.budgett.app.ui.theme.BudgettColors
import com.budgett.app.ui.theme.BudgettSpace
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.UUID

private fun id() = UUID.randomUUID().toString()
private fun dateLabel(date: Instant?) = date?.atZone(ZoneId.systemDefault())
    ?.format(DateTimeFormatter.ofPattern("d MMM yyyy, h:mm a")) ?: "Date unavailable"
private fun amountText(money: Money) = java.math.BigDecimal.valueOf(money.minor, 2).stripTrailingZeros().toPlainString()

@Composable
private fun CardBlock(content: @Composable ColumnScope.() -> Unit) {
    Surface(color = BudgettColors.Surface, shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp), content = content)
    }
}

@Composable
fun LedgerHome(state: LedgerState, onAdd: () -> Unit, onAccounts: () -> Unit,
    onAccount: (String) -> Unit, onTransaction: (String) -> Unit, onQuick: (QuickTemplate) -> Unit,
    onRemoveQuick: (String) -> Unit, onStats: () -> Unit, onRetry: () -> Unit,
    onNotifications: () -> Unit, onSettlements: () -> Unit, unread: Int, onQuickPicker: () -> Unit, displayName: String) {
    val currency = state.preferences.currency
    fun money(m: Money) = formatMoney(m, currency)
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(BudgettSpace.screen),
        verticalArrangement = Arrangement.spacedBy(16.dp)) {
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically) {
                Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    Surface(shape = androidx.compose.foundation.shape.CircleShape, color = MaterialTheme.colorScheme.primaryContainer) {
                        Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) {
                            Text(displayName.take(1).uppercase(), style = MaterialTheme.typography.titleLarge)
                        }
                    }
                    Column {
                        Text(displayName, style = MaterialTheme.typography.labelSmall, color = BudgettColors.SecondaryText)
                        Text("Overview", style = MaterialTheme.typography.headlineLarge)
                    }
                }
                IconButton(onClick = onNotifications, modifier = Modifier.semantics {
                    contentDescription = if (unread > 0) "Notifications, $unread unread" else "Notifications"
                }) {
                    Box {
                        com.budgett.app.ui.components.BudgettIcon(com.budgett.app.ui.components.BudgettIconName.Bell, BudgettColors.Accent)
                        if (unread > 0) Text(unread.coerceAtMost(99).toString(), color = BudgettColors.Accent,
                            style = MaterialTheme.typography.labelSmall, modifier = Modifier.align(Alignment.TopEnd))
                    }
                }
            }
            if (state.cached) Text("Showing cached data", color = BudgettColors.Warning)
            if (state.pending) Text("Changes waiting to sync", color = BudgettColors.Warning)
            state.error?.let { Text(it, color = BudgettColors.Expense); TextButton(onClick = onRetry) { Text("Retry") } }
        }
        item {
            Column(Modifier.fillMaxWidth().background(Brush.linearGradient(listOf(
                MaterialTheme.colorScheme.primaryContainer, Color(0xFF302341))), RoundedCornerShape(28.dp))
                .padding(22.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Total balance", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onPrimaryContainer)
                Text(if (state.accountsLoaded) money(Money(state.accounts.sumOf { it.balance.minor })) else "—",
                    style = MaterialTheme.typography.displayLarge)
                Spacer(Modifier.height(8.dp))
                Text("This month", style = MaterialTheme.typography.labelMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(Triple("Income", state.monthIncome, Color(0xFFCBDD87)),
                        Triple("Expenses", state.monthExpense, Color(0xFFFFB68F))).forEach { (label, value, tint) ->
                        Surface(Modifier.weight(1f), color = tint, contentColor = Color(0xFF261F27),
                            shape = RoundedCornerShape(16.dp)) {
                            Column(Modifier.padding(12.dp)) {
                                Text(label, style = MaterialTheme.typography.labelMedium)
                                Text(value?.let(::money) ?: "—", style = MaterialTheme.typography.titleMedium)
                            }
                        }
                    }
                }
                if (state.monthCached) Text("Last saved monthly totals", color = BudgettColors.Warning)
                state.monthError?.let { Text(it, color = BudgettColors.Warning) }
            }
        }
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("Accounts", style = MaterialTheme.typography.titleLarge)
                TextButton(onClick = onAccounts) { Text("Manage") }
            }
            if (!state.accountsLoaded) LinearProgressIndicator(Modifier.fillMaxWidth())
            else if (state.accounts.isEmpty()) Button(onClick = onAccounts) { Text("Add account") }
            else Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                state.accounts.sortedByDescending { it.isDefault }.forEach { a ->
                    Surface(Modifier.width(206.dp).clickable { onAccount(a.id) }, color = BudgettColors.Surface,
                        shape = RoundedCornerShape(14.dp)) {
                        Column(Modifier.padding(14.dp)) {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically) {
                                FinanceGlyph(a.type, a.color)
                                Text(AccountType.from(a.type).label, style = MaterialTheme.typography.labelMedium,
                                    color = BudgettColors.SecondaryText)
                            }
                            Spacer(Modifier.height(16.dp))
                            Text(a.name, style = MaterialTheme.typography.titleMedium)
                            Text(money(a.balance), color = BudgettColors.Accent)
                        }
                    }
                }
            }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = onAdd) { Text("New transaction") }
                OutlinedButton(onClick = onStats) { Text("Stats") }
                TextButton(onClick = onSettlements) { Text("Settlements") }
            }
        }
        if (state.templates.isNotEmpty()) {
            item {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Quick transactions", style = MaterialTheme.typography.titleLarge)
                    TextButton(onClick = onQuickPicker) { Text("Choose") }
                }
            }
            items(state.templates, key = { it.id }) { t ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    TextButton(onClick = { onQuick(t) }) { Text("${t.title} · ${money(t.amount)}") }
                    TextButton(onClick = { onRemoveQuick(t.id) }) { Text("Remove") }
                }
            }
        }
        item { Text("Recent activity", style = MaterialTheme.typography.titleLarge) }
        if (!state.recentLoaded) item { LinearProgressIndicator(Modifier.fillMaxWidth()) }
        else if (state.recent.isEmpty()) item { Text("No transactions yet.", color = BudgettColors.SecondaryText) }
        itemsIndexed(state.recent, key = { _, row -> row.id }) { index, row ->
            fun day(value: Instant?) = value?.atZone(ZoneId.systemDefault())?.toLocalDate()
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (index == 0 || day(state.recent[index - 1].date) != day(row.date)) {
                    Text(day(row.date)?.toString() ?: "Date unavailable", color = BudgettColors.SecondaryText)
                }
                CardBlock {
                    Row(Modifier.fillMaxWidth().clickable { onTransaction(row.id) },
                        horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        CategoryGlyph(row.category, state.categories)
                        Column(Modifier.weight(1f)) {
                            Text(row.title, style = MaterialTheme.typography.titleMedium)
                            val account = state.accounts.find { it.id == row.accountId }?.name ?: row.accountId
                            val people = row.participants.joinToString(", ") { it.displayName }
                            Text(listOf(account, people).filter { it.isNotBlank() }.joinToString(" · "),
                                color = BudgettColors.SecondaryText)
                            Text(money(row.amount), color = if (row.amount.minor < 0) BudgettColors.Expense else BudgettColors.Income)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Page(title: String, busy: Boolean, message: String?, back: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    BackHandler(enabled = busy) { }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding().padding(BudgettSpace.screen),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        TextButton(onClick = back, enabled = !busy) { Text("Back") }
        Text(title, style = MaterialTheme.typography.headlineLarge)
        if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
        message?.let { Text(it, color = BudgettColors.Expense) }
        content()
    }
}

@Composable
fun AccountList(state: LedgerState, back: () -> Unit, add: () -> Unit, open: (String) -> Unit) {
    Page("Accounts", state.busy, state.message, back) {
        Button(onClick = add) { Text("Add account") }
        if (!state.accountsLoaded) LinearProgressIndicator(Modifier.fillMaxWidth())
        if (state.accountsLoaded && state.accounts.isEmpty()) Text("Add an account to start tracking transactions.")
        state.accounts.forEach { a ->
            CardBlock {
                Column(Modifier.fillMaxWidth().clickable { open(a.id) }) {
                    Text(a.name + if (a.isDefault) " · Default" else "", style = MaterialTheme.typography.titleMedium)
                    Text("${AccountType.from(a.type).label} · ${formatMoney(a.balance, state.preferences.currency)}")
                }
            }
        }
    }
}

@Composable
fun AccountForm(state: LedgerState, controller: LedgerController, account: Account?, back: () -> Unit) {
    val scope = rememberCoroutineScope()
    val operation = rememberSaveable { id() }
    val accountId = account?.id ?: operation
    val originalBalance = rememberSaveable(accountId) { account?.balance?.minor ?: 0L }
    val original = account?.copy(balance = Money(originalBalance))
    var name by rememberSaveable(accountId) { mutableStateOf(account?.name.orEmpty()) }
    var amount by rememberSaveable(accountId) { mutableStateOf(account?.balance?.let(::amountText) ?: "0") }
    var type by rememberSaveable(accountId) { mutableStateOf(AccountType.from(account?.type.orEmpty())) }
    val colors = listOf("#A6D48E", "#D0BCFF", "#A9C7FF", "#FFB68F", "#F5B7CE", "#8FCDE6")
    var color by rememberSaveable(accountId) { mutableStateOf(account?.color ?: colors.first()) }
    var icon by rememberSaveable(accountId) { mutableStateOf(account?.icon ?: type.icon) }
    var localError by remember { mutableStateOf<String?>(null) }
    var confirmDelete by remember { mutableStateOf(false) }
    if (confirmDelete) Confirm("Delete account?", "Only empty accounts without history can be deleted.",
        { confirmDelete = false }) {
        confirmDelete = false
        scope.launch { if (controller.perform { controller.repository.deleteAccount(controller.uid, accountId) }) back() }
    }
    Page(if (account == null) "Add account" else "Edit account", state.busy, localError ?: state.message, back) {
        OutlinedTextField(name, { name = it }, label = { Text("Name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(amount, { amount = it }, label = { Text("Balance") }, singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth())
        Text("Account type")
        AccountType.entries.forEach { t ->
            FilterChip(selected = type == t, onClick = { type = t; icon = t.icon }, label = { Text(t.label) })
        }
        Text("Color")
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            colors.forEach { c ->
                FilterChip(selected = color == c, onClick = { color = c }, label = { Text(c) })
            }
        }
        Text("Icon")
        listOf("cash", "qrcode-scan", "bank", "wallet", "credit-card").forEach { i ->
            FilterChip(selected = icon == i, onClick = { icon = i }, label = { Text(i) })
        }
        Button(enabled = !state.busy, onClick = {
            val parsed = Money.parse(amount)
            if (name.isBlank() || parsed == null) localError = "Enter a name and valid balance."
            else {
                localError = null
                scope.launch {
                    if (controller.perform { controller.repository.saveAccount(controller.uid, accountId,
                        AccountDraft(name, type, parsed, icon, color), original) }) back()
                }
            }
        }) { Text("Save account") }
        if (account != null) {
            OutlinedButton(enabled = !state.busy, onClick = {
                scope.launch { controller.perform { controller.repository.setDefault(controller.uid, accountId) } }
            }) { Text(if (account.isDefault) "Default account" else "Set as default") }
            OutlinedButton(enabled = !state.busy, onClick = {
                scope.launch { controller.perform { controller.savePreferenceAccount(accountId) } }
            }) { Text(if (state.preferences.defaultAccountId == accountId) "Preferred for new transactions" else "Prefer for new transactions") }
            TextButton(enabled = !state.busy, onClick = { confirmDelete = true }) { Text("Delete account") }
        }
    }
}

@Composable
fun TransactionForm(state: LedgerState, controller: LedgerController, original: PersonalTransaction?,
    template: QuickTemplate?, back: () -> Unit, people: PeopleController? = null, addAccount: () -> Unit = {}) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val operation = rememberSaveable { id() }
    val date = rememberSaveable { (original?.date ?: Instant.now()).toString() }
    var title by rememberSaveable { mutableStateOf(original?.title ?: template?.title.orEmpty()) }
    var amount by rememberSaveable { mutableStateOf(original?.amount?.let { amountText(Money(kotlin.math.abs(it.minor))) }
        ?: template?.amount?.let(::amountText).orEmpty()) }
    var type by rememberSaveable { mutableStateOf(if (original != null) {
        if (original.type == "income") EntryType.INCOME else EntryType.EXPENSE
    } else template?.type ?: EntryType.EXPENSE) }
    var category by rememberSaveable { mutableStateOf(original?.category ?: template?.category
        ?: state.preferences.defaultCategoryId ?: "other") }
    var accountId by rememberSaveable { mutableStateOf(original?.accountId ?: template?.accountId
        ?: FinanceMath.defaultAccount(state.accounts, state.preferences.defaultAccountId)?.id.orEmpty()) }
    var accountTouched by rememberSaveable { mutableStateOf(false) }
    var note by rememberSaveable { mutableStateOf(original?.note ?: template?.note.orEmpty()) }
    val splitLocked = original?.participants?.isNotEmpty() == true
    var splitOpen by remember { mutableStateOf(false) }
    var selected by rememberSaveable { mutableStateOf(arrayListOf<String>()) }
    var shares by rememberSaveable { mutableStateOf(arrayListOf<String>()) }
    var equal by rememberSaveable { mutableStateOf(true) }
    val peopleState = people?.state?.collectAsStateWithLifecycle()?.value
    if (people != null && selected.isNotEmpty()) ObservePeople(people)
    if (splitOpen && people != null) SplitSheet(people, Money.parse(amount), state.preferences.currency,
        selected, shares, equal, { splitOpen = false }) { keys, values, mode ->
        selected = ArrayList(keys); shares = ArrayList(values); equal = mode; splitOpen = false
    }
    var saveQuick by rememberSaveable { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var categoryOpen by remember { mutableStateOf(false) }
    var newCategory by remember { mutableStateOf(false) }
    var categoryName by remember { mutableStateOf("") }
    if (newCategory) AlertDialog(onDismissRequest = { newCategory = false },
        title = { Text("Add category") },
        text = { OutlinedTextField(categoryName, { categoryName = it }, label = { Text("Name") }, singleLine = true) },
        confirmButton = { TextButton(enabled = categoryName.isNotBlank(), onClick = {
            scope.launch {
                if (controller.perform { category = controller.addCategory(categoryName) }) {
                    categoryName = ""
                    newCategory = false
                }
            }
        }) { Text("Add") } },
        dismissButton = { TextButton(onClick = { newCategory = false }) { Text("Cancel") } })
    var accountOpen by remember { mutableStateOf(false) }
    LaunchedEffect(state.categories, category) {
        if (original == null && state.categories.any { it.id == category && it.archived }) {
            category = CatalogRules.categoryOrDefault(category, state.preferences.defaultCategoryId, state.categories)
        }
    }
    LaunchedEffect(state.accountsLoaded, state.accounts, state.preferences.defaultAccountId) {
        if (original == null && state.accountsLoaded &&
            (!accountTouched || state.accounts.none { it.id == accountId })) {
            accountId = template?.accountId?.takeIf { id -> state.accounts.any { it.id == id } }
                ?: FinanceMath.defaultAccount(state.accounts, state.preferences.defaultAccountId)?.id.orEmpty()
        }
    }
    Page(if (original == null) "New transaction" else "Edit transaction", state.busy, error ?: state.message, back) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            EntryType.entries.forEach { t ->
                FilterChip(selected = type == t, onClick = { type = t; if (t == EntryType.INCOME) selected = arrayListOf() }, enabled = !splitLocked, label = { Text(if (t == EntryType.EXPENSE) "Expense" else "Income") })
            }
        }
        OutlinedTextField(title, { title = it }, label = { Text("Title") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(amount, { amount = it }, label = { Text("Amount") }, singleLine = true, enabled = !splitLocked,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.fillMaxWidth())
        OutlinedButton(onClick = { categoryOpen = true }) {
            Text("Category · " + (state.categories.find { it.id == category }?.label ?: category))
        }
        DropdownMenu(expanded = categoryOpen, onDismissRequest = { categoryOpen = false }) {
            state.categories.filter { !it.archived }.forEach { c -> DropdownMenuItem(text = { Text(c.label) }, onClick = { category = c.id; categoryOpen = false }) }
            DropdownMenuItem(text = { Text("Add category") }, onClick = { categoryOpen = false; newCategory = true })
        }
        OutlinedButton(onClick = { accountOpen = true }, enabled = state.accounts.isNotEmpty() && !splitLocked) {
            Text("Account · " + (state.accounts.find { it.id == accountId }?.name ?: "Select account"))
        }
        DropdownMenu(expanded = accountOpen, onDismissRequest = { accountOpen = false }) {
            state.accounts.forEach { a -> DropdownMenuItem(text = {
                Text("${a.name} · ${formatMoney(a.balance, state.preferences.currency)}")
            }, onClick = { accountId = a.id; accountTouched = true; accountOpen = false }) }
        }
        if (state.accountsLoaded && state.accounts.isEmpty()) {
            Text("Create an account before saving.")
            OutlinedButton(onClick = addAccount) { Text("Add account") }
        }
        OutlinedTextField(note, { note = it }, label = { Text("Note (optional)") }, modifier = Modifier.fillMaxWidth())
        if (splitLocked) Text("Edit individual shares in People. Recreate the expense to change its total or account.", color = BudgettColors.Warning)
        else if (type == EntryType.EXPENSE && people != null) {
            OutlinedButton(onClick = { splitOpen = true }, enabled = (Money.parse(amount)?.minor ?: 0) > 0) {
                Text(if (selected.isEmpty()) "Split with people" else "Split · ${selected.size} people")
            }
            if (selected.isNotEmpty()) TextButton(onClick = { selected = arrayListOf(); shares = arrayListOf() }) { Text("Remove split") }
        }
        if (original == null && template == null) Row {
            Checkbox(saveQuick, { saveQuick = it }); Text("Save as quick transaction", Modifier.padding(top = 12.dp))
        }
        Button(enabled = !state.busy && state.accounts.isNotEmpty(), onClick = {
            val parsed = Money.parse(amount)
            if (title.isBlank() || parsed == null || parsed.minor <= 0 || state.accounts.none { it.id == accountId })
                error = "Enter a title, positive amount and valid account."
            else {
                error = null
                val draft = PersonalDraft(title, parsed, type, category, accountId, note, Instant.parse(date))
                val split = if (selected.isEmpty()) null else try {
                    resolveSplit(parsed, peopleState?.people.orEmpty(), selected, shares, equal)
                } catch (e: Exception) { error = e.message; return@Button }
                scope.launch {
                    val saved = controller.perform {
                        if (splitLocked && original != null && people != null)
                            people.repository.changeParent(controller.uid, original, draft, operation)
                        else if (original == null && split != null && people != null)
                            people.repository.createSplit(controller.uid, controller.name, operation, draft, split)
                        else if (original == null) controller.repository.createTransaction(controller.uid, controller.name, operation, draft)
                        else controller.repository.editTransaction(controller.uid, original.id, original, draft, operation)
                    }
                    if (saved) {
                        controller.refreshTotals()
                        val localResult = if (original == null) runCatching {
                            controller.finishTemplate(draft, template?.id, operation, saveQuick)
                        } else Result.success(Unit)
                        android.widget.Toast.makeText(context,
                            if (localResult.isSuccess) "Transaction saved" else "Transaction saved. Quick template could not be updated.",
                            android.widget.Toast.LENGTH_SHORT).show()
                        back()
                    }
                }
            }
        }) { Text(if (state.busy) "Saving…" else "Save transaction") }
    }
}

@Composable
fun TransactionDetail(state: LedgerState, controller: LedgerController, transactionId: String, people: PeopleController,
    back: () -> Unit, edit: () -> Unit) {
    var result by remember(transactionId) { mutableStateOf<PersonalTransaction?>(null) }
    var loaded by remember(transactionId) { mutableStateOf(false) }
    var error by remember(transactionId) { mutableStateOf<String?>(null) }
    var confirmDelete by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(transactionId) {
        try { result = controller.repository.transaction(controller.uid, transactionId) }
        catch (e: Exception) { if (e is kotlinx.coroutines.CancellationException) throw e; error = e.message ?: "Unable to load transaction." }
        loaded = true
    }
    val row = result
    if (confirmDelete && row != null) Confirm("Delete transaction?", "The account balance will be restored.",
        { confirmDelete = false }) {
        confirmDelete = false
        scope.launch { if (controller.perform { if (row.participants.isNotEmpty()) people.repository.changeParent(controller.uid, row)
            else controller.repository.deleteTransaction(controller.uid, transactionId, row) }) {
            controller.refreshTotals()
            back()
        } }
    }
    Page("Transaction detail", state.busy, error ?: state.message, back) {
        if (!loaded) LinearProgressIndicator(Modifier.fillMaxWidth())
        else if (row == null) Text("Transaction unavailable.")
        else {
            Text(row.title, style = MaterialTheme.typography.titleLarge)
            val displayAmount = if (row.createdBy == controller.uid) row.amount else {
                val share = row.participants.firstOrNull { it.uid == controller.uid }?.amount ?: Money(0)
                Money(if (row.type == "expense") -kotlin.math.abs(share.minor) else kotlin.math.abs(share.minor))
            }
            Text(formatMoney(displayAmount, state.preferences.currency), style = MaterialTheme.typography.headlineLarge)
            Text("Type · ${row.type}")
            Text("Category · " + (state.categories.find { it.id == row.category }?.label ?: row.category))
            Text("Date · ${dateLabel(row.date)}")
            if (row.createdBy == controller.uid)
                Text("Account · " + (state.accounts.find { it.id == row.accountId }?.name ?: row.accountId))
            if (!row.note.isNullOrBlank()) Text("Note · ${row.note}")
            if (row.createdBy != controller.uid) Text("This transaction was shared with you.", color = BudgettColors.SecondaryText)
            else {
                Button(onClick = edit, enabled = !state.busy) { Text("Edit") }
                TextButton(onClick = { confirmDelete = true }, enabled = !state.busy) { Text("Delete") }
            }
        }
    }
}

@Composable
fun EditTransactionLoader(state: LedgerState, controller: LedgerController, people: PeopleController, id: String, back: () -> Unit) {
    var row by remember(id) { mutableStateOf<PersonalTransaction?>(null) }
    var error by remember(id) { mutableStateOf<String?>(null) }
    LaunchedEffect(id) {
        try { row = controller.repository.transaction(controller.uid, id) ?: throw IllegalStateException("Transaction unavailable.") }
        catch (e: Exception) { if (e is kotlinx.coroutines.CancellationException) throw e; error = e.message }
    }
    val current = row
    if (current != null) TransactionForm(state, controller, current, null, back, people)
    else Page("Edit transaction", false, error, back) { if (error == null) CircularProgressIndicator() }
}

@Composable
private fun Confirm(title: String, text: String, cancel: () -> Unit, confirm: () -> Unit) {
    AlertDialog(onDismissRequest = cancel, title = { Text(title) }, text = { Text(text) },
        confirmButton = { TextButton(onClick = confirm) { Text("Delete") } },
        dismissButton = { TextButton(onClick = cancel) { Text("Cancel") } })
}
