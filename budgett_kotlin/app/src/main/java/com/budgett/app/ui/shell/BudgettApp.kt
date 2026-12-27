package com.budgett.app.ui.shell

import android.net.Uri
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import androidx.navigation.compose.*
import com.budgett.app.data.ledger.*
import com.budgett.app.data.history.HistoryController
import com.budgett.app.data.people.PeopleController
import com.budgett.app.data.settlement.SettlementController
import com.budgett.app.data.notifications.InboxController
import com.budgett.app.domain.InboxRules
import com.budgett.app.domain.InboxType
import com.budgett.app.ui.settlement.*
import com.budgett.app.ui.settings.*
import com.budgett.app.domain.UserProfile
import com.budgett.app.session.SessionViewModel
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.budgett.app.domain.PersonKey
import com.budgett.app.domain.PersonKind
import com.budgett.app.ui.people.*
import com.budgett.app.domain.HistoryKind
import com.budgett.app.ui.history.*
import com.budgett.app.navigation.BudgettDestination
import com.budgett.app.navigation.NEW_TRANSACTION_ROUTE
import com.budgett.app.ui.components.BudgettIcon
import com.budgett.app.ui.components.BudgettIconName
import com.budgett.app.ui.ledger.*
import com.budgett.app.ui.theme.BudgettColors
import com.budgett.app.ui.theme.BudgettSpace
import kotlinx.coroutines.launch

private fun BudgettDestination.icon() = when (this) {
    BudgettDestination.Home -> BudgettIconName.Home
    BudgettDestination.People -> BudgettIconName.People
    BudgettDestination.Activity -> BudgettIconName.Activity
    BudgettDestination.Stats -> BudgettIconName.Stats
    BudgettDestination.Profile -> BudgettIconName.Profile
}

@Composable
fun BudgettApp(controller: LedgerController, state: LedgerState, history: HistoryController, people: PeopleController, settlements: SettlementController, inbox: InboxController, session: SessionViewModel, profile: UserProfile, onSignOut: () -> Unit,
    signingOut: Boolean, sessionError: String?) {
    val haptic = LocalHapticFeedback.current
    val inboxItems by inbox.items.collectAsStateWithLifecycle()
    val nav = rememberNavController()
    val scope = rememberCoroutineScope()
    val entry by nav.currentBackStackEntryAsState()
    val current = BudgettDestination.fromRoute(entry?.destination?.route)
    var quickId by rememberSaveable { mutableStateOf<String?>(null) }
    var showQuickPicker by remember { mutableStateOf(false) }
    var showSignOut by remember { mutableStateOf(false) }
    var removeQuick by remember { mutableStateOf<String?>(null) }
    fun go(route: String) {
        if (state.preferences.haptics) haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
        if (route.startsWith("settings/")) session.clearAction()
        controller.clearMessage(); nav.navigate(route)
    }
    fun add() { quickId = null; go(NEW_TRANSACTION_ROUTE) }
    val back: () -> Unit = { controller.clearMessage(); nav.popBackStack(); Unit }
    if (showQuickPicker) AlertDialog(onDismissRequest = { showQuickPicker = false },
        title = { Text("Quick transactions") },
        text = {
            Column(Modifier.heightIn(max = 360.dp).verticalScroll(androidx.compose.foundation.rememberScrollState())) {
                state.templates.forEach { template ->
                    TextButton(onClick = { showQuickPicker = false; quickId = template.id; go(NEW_TRANSACTION_ROUTE) }) {
                        Text(template.title)
                    }
                }
            }
        }, confirmButton = { TextButton(onClick = { showQuickPicker = false }) { Text("Close") } })
    if (showSignOut) AlertDialog(onDismissRequest = { showSignOut = false }, title = { Text("Sign out?") },
        confirmButton = { TextButton(onClick = { showSignOut = false; onSignOut() }) { Text("Sign out") } },
        dismissButton = { TextButton(onClick = { showSignOut = false }) { Text("Cancel") } })
    removeQuick?.let { id ->
        AlertDialog(onDismissRequest = { removeQuick = null }, title = { Text("Remove quick transaction?") },
            confirmButton = { TextButton(onClick = { removeQuick = null; scope.launch { controller.removeTemplate(id) } }) { Text("Remove") } },
            dismissButton = { TextButton(onClick = { removeQuick = null }) { Text("Cancel") } })
    }
    Scaffold(containerColor = BudgettColors.Background, contentWindowInsets = WindowInsets.safeDrawing,
        bottomBar = {
            if (current != null) Surface(color = BudgettColors.Surface) {
                Row(Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 8.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically) {
                    BudgettDestination.entries.forEach { destination ->
                        val active = current == destination
                        Column(Modifier.weight(1f).clip(RoundedCornerShape(12.dp))
                            .semantics { selected = active }.clickable(role = Role.Tab) {
                                if (!active) nav.navigate(destination.route) {
                                    popUpTo(BudgettDestination.Home.route) { saveState = true }
                                    launchSingleTop = true
                                    restoreState = true
                                }
                            }.padding(vertical = 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                            val color = if (active) BudgettColors.Accent else BudgettColors.SecondaryText
                            Box(Modifier.background(if (active) MaterialTheme.colorScheme.primaryContainer else BudgettColors.Surface,
                                RoundedCornerShape(16.dp)).padding(horizontal = 10.dp, vertical = 3.dp)) {
                                BudgettIcon(destination.icon(), color)
                            }
                            Spacer(Modifier.height(3.dp))
                            Text(destination.label, style = MaterialTheme.typography.labelSmall, color = color)
                        }
                    }
                    IconButton(onClick = ::add, modifier = Modifier.size(48.dp).background(BudgettColors.Accent, CircleShape)
                        .semantics { contentDescription = "New transaction" }) {
                        BudgettIcon(BudgettIconName.Add, BudgettColors.OnAccent)
                    }
                }
            }
        }) { padding ->
        Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.TopCenter) {
        NavHost(nav, startDestination = BudgettDestination.Home.route, modifier = Modifier.widthIn(max = 840.dp).fillMaxSize()) {
            composable(BudgettDestination.Home.route) {
                LedgerHome(state, ::add, { go("accounts") }, { go("accounts/edit/${Uri.encode(it)}") },
                    { go("transaction/detail/${Uri.encode(it)}") }, { quickId = it.id; go(NEW_TRANSACTION_ROUTE) },
                    { removeQuick = it }, { nav.navigate(BudgettDestination.Stats.route) }, controller::retry,
                    { go("notifications") }, { go("settlements") }, InboxRules.unread(inboxItems),
                    { showQuickPicker = true }, profile.displayName)
            }
            BudgettDestination.entries.filter { it != BudgettDestination.Home }.forEach { destination ->
                composable(destination.route) {
                    if (destination == BudgettDestination.People) {
                        PeopleScreen(people, state.preferences.currency,
                            { go("person/${it.kind.name}/${Uri.encode(it.id)}") },
                            { go("contact/new") }, { go("contact/edit/${Uri.encode(it)}") })
                    } else if (destination == BudgettDestination.Activity) {
                        ActivityHistory(history, state, { go("transaction/detail/${Uri.encode(it)}") },
                            { go("settlement/detail/${Uri.encode(it)}") })
                    } else if (destination == BudgettDestination.Stats) {
                        StatsScreen(history, state) { id, kind, window ->
                            val start = window.start?.toEpochMilli()?.toString() ?: "all"
                            val end = window.endExclusive?.toEpochMilli()?.toString() ?: "all"
                            go("category/${Uri.encode(id)}/${kind.name}/$start/$end")
                        }
                    } else if (destination == BudgettDestination.Profile) {
                        ProfileHome(profile, session, signingOut, sessionError, { go(it) }, { showSignOut = true })
                    }
                }
            }
            composable("settings/backup") { BackupSettings(controller, inbox, back) }
            composable("settings/profile") { EditProfile(profile, session, back) }
            composable("settings/password") { PasswordSettings(session, back) }
            composable("settings/defaults") { DefaultsSettings(state, controller, back) }
            composable("settings/categories") { CategorySettings(state, controller, back) }
            composable("settings/templates") {
                TemplateSettings(state, controller, back) { id ->
                    go("settings/template/${id?.let(Uri::encode) ?: "new"}")
                }
            }
            composable("settings/template/{id}") { entry ->
                val id = entry.arguments?.getString("id")?.takeUnless { it == "new" }
                TemplateEditor(state, controller, id, back)
            }
            composable("accounts") { AccountList(state, back, { go("accounts/new") }, { go("accounts/edit/${Uri.encode(it)}") }) }
            composable("accounts/new") { AccountForm(state, controller, null, back) }
            composable("accounts/edit/{id}") { entry ->
                val id = entry.arguments?.getString("id")
                val account = state.accounts.find { it.id == id }
                if (account != null) AccountForm(state, controller, account, back)
                else MissingPage(if (state.accountsLoaded) "Account unavailable." else "Loading account…", back)
            }
            composable(NEW_TRANSACTION_ROUTE) {
                TransactionForm(state, controller, null, state.templates.find { it.id == quickId }, back, people) { go("accounts/new") }
            }
            composable("transaction/detail/{id}") { entry ->
                val id = entry.arguments?.getString("id").orEmpty()
                TransactionDetail(state, controller, id, people, back) { go("transaction/edit/${Uri.encode(id)}") }
            }
            composable("contact/new") { ContactForm(people, null, back) }
            composable("contact/edit/{id}") { entry -> ContactForm(people, entry.arguments?.getString("id"), back) }
            composable("person/{kind}/{id}") { entry ->
                val kind = runCatching { PersonKind.valueOf(entry.arguments?.getString("kind").orEmpty()) }.getOrNull()
                val id = entry.arguments?.getString("id").orEmpty()
                if (kind != null && id.isNotBlank()) PersonDetail(people, PersonKey(kind, id), state.preferences.currency, back,
                    editContact = { go("contact/edit/${Uri.encode(id)}") },
                    settleFriend = { go("settlement/form/${Uri.encode(id)}/none") })
                else MissingPage("Person unavailable.", back)
            }
            composable("settlement/detail/{id}") { entry ->
                val id = entry.arguments?.getString("id").orEmpty()
                SettlementDetail(settlements, state, id, back) { friend, request ->
                    go("settlement/form/${Uri.encode(friend)}/${Uri.encode(request)}")
                }
            }
            composable("settlements") {
                SettlementList(settlements, state.preferences.currency, back,
                    { go("settlement/detail/${Uri.encode(it)}") }, { go("settlement/new") })
            }
            composable("settlement/new") { SettlementForm(settlements, people, state, null, null, back) }
            composable("settlement/form/{friend}/{request}") { entry ->
                val request = entry.arguments?.getString("request")?.takeUnless { it == "none" }
                SettlementForm(settlements, people, state, entry.arguments?.getString("friend"), request, back)
            }
            composable("people/requests") {
                Column(Modifier.fillMaxSize()) {
                    TextButton(onClick = back) { Text("Back") }
                    PeopleScreen(people, state.preferences.currency,
                        { go("person/${it.kind.name}/${Uri.encode(it.id)}") },
                        { go("contact/new") }, { go("contact/edit/${Uri.encode(it)}") }, "Requests")
                }
            }
            composable("notifications/settings") {
                var error by remember { mutableStateOf<String?>(null) }
                Column(Modifier.fillMaxSize().padding(BudgettSpace.screen), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    TextButton(onClick = back) { Text("Back") }
                    Text("Notification settings", style = MaterialTheme.typography.headlineLarge)
                    Row {
                        Text("Local notifications", Modifier.weight(1f))
                        Switch(checked = state.preferences.notifications, onCheckedChange = { enabled ->
                            scope.launch {
                                try { controller.setNotifications(enabled); error = null }
                                catch (e: kotlinx.coroutines.CancellationException) { throw e }
                                catch (e: Exception) { error = "Unable to save notification settings." }
                            }
                        })
                    }
                    Text("When enabled, recent shared expenses, requests and settlements appear in this device's inbox while the app is open.")
                    error?.let { Text(it, color = BudgettColors.Expense) }
                }
            }
            composable("notifications") {
                var unavailable by remember { mutableStateOf(false) }
                InboxScreen(inbox, back) { item ->
                    when (item.type) {
                        InboxType.SETTLEMENT -> item.targetId?.let { go("settlement/detail/${Uri.encode(it)}") } ?: run { unavailable = true }
                        InboxType.FRIEND_REQUEST -> go("people/requests")
                        InboxType.TRANSACTION -> item.personId?.let { go("person/FRIEND/${Uri.encode(it)}") } ?: run { unavailable = true }
                        else -> unavailable = true
                    }
                }
                if (unavailable) AlertDialog(onDismissRequest = { unavailable = false }, title = { Text("Item unavailable") },
                    confirmButton = { TextButton(onClick = { unavailable = false }) { Text("OK") } })
            }
            composable("category/{id}/{kind}/{start}/{end}") { entry ->
                val args = entry.arguments
                val id = args?.getString("id").orEmpty()
                val kind = runCatching { HistoryKind.valueOf(args?.getString("kind").orEmpty()) }.getOrNull()
                val window = runCatching { parseWindow(args?.getString("start"), args?.getString("end")) }.getOrNull()
                if (kind != null && window != null && id.isNotBlank()) {
                    CategoryDetail(history, state, id, kind, window, back) { go("transaction/detail/${Uri.encode(it)}") }
                } else MissingPage("Category unavailable.", back)
            }
            composable("transaction/edit/{id}") { entry ->
                EditTransactionLoader(state, controller, people, entry.arguments?.getString("id").orEmpty(), back)
            }
        }
        }
    }
}

@Composable
private fun MissingPage(message: String, back: () -> Unit) {
    Column(Modifier.fillMaxSize().padding(BudgettSpace.screen)) {
        TextButton(onClick = back) { Text("Back") }
        Text(message)
    }
}
