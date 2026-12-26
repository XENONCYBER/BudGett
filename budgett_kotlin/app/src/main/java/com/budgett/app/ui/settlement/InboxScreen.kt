package com.budgett.app.ui.settlement

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.budgett.app.data.notifications.InboxController
import com.budgett.app.domain.*
import com.budgett.app.ui.theme.BudgettColors
import com.budgett.app.ui.theme.BudgettSpace
import java.time.Instant
import java.time.ZoneId

@Composable
fun InboxScreen(controller: InboxController, back: () -> Unit, open: (InboxItem) -> Unit) {
    val items by controller.items.collectAsStateWithLifecycle()
    val error by controller.error.collectAsStateWithLifecycle()
    var tab by rememberSaveable { mutableStateOf("All") }
    var archived by rememberSaveable { mutableStateOf(false) }
    var search by rememberSaveable { mutableStateOf("") }
    var removeId by remember { mutableStateOf<String?>(null) }
    val visible = items.filter {
        it.hidden == archived && (tab == "All" ||
            tab == "Transactions" && it.type in setOf(InboxType.TRANSACTION, InboxType.FRIEND_REQUEST) ||
            tab == "Settlements" && it.type == InboxType.SETTLEMENT) &&
            (search.isBlank() || "${it.title} ${it.message}".contains(search, true))
    }
    removeId?.let { id -> AlertDialog(onDismissRequest = { removeId = null }, title = { Text("Delete notification?") },
        text = { Text("This removes it from this device's inbox.") },
        confirmButton = { TextButton(onClick = { controller.update { remove(id) }; removeId = null }) { Text("Delete") } },
        dismissButton = { TextButton(onClick = { removeId = null }) { Text("Cancel") } }) }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(BudgettSpace.screen),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { TextButton(onClick = back) { Text("Back") }; Text("Notifications", style = MaterialTheme.typography.headlineLarge) }
        item {
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("All", "Transactions", "Settlements").forEach { t ->
                    FilterChip(tab == t, { tab = t }, label = { Text(t) })
                }
            }
            Row {
                TextButton(onClick = { archived = !archived }) { Text(if (archived) "Show inbox" else "Show archive") }
                TextButton(onClick = { controller.update { readAll() } }) { Text("Mark all read") }
            }
            OutlinedTextField(search, { search = it }, label = { Text("Search notifications") }, singleLine = true)
            error?.let { Text(it, color = BudgettColors.Expense) }
        }
        if (visible.isEmpty()) item { Text("No notifications here.") }
        items(visible, key = { it.id }) { n ->
            Surface(color = BudgettColors.Surface, modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                    Text((if (!n.read) "● " else "") + n.title, style = MaterialTheme.typography.titleMedium)
                    Text(n.message)
                    Text("${n.status.name.lowercase()} · ${Instant.ofEpochMilli(n.createdAt).atZone(ZoneId.systemDefault()).toLocalDate()}",
                        color = BudgettColors.SecondaryText)
                    Row(Modifier.horizontalScroll(rememberScrollState())) {
                        TextButton(onClick = { controller.update { read(n.id) }; open(n) }) { Text("Open") }
                        if (!n.hidden) TextButton(onClick = { controller.update { archive(n.id) } }) { Text("Archive") }
                        TextButton(onClick = { removeId = n.id }) { Text("Delete") }
                    }
                }
            }
        }
    }
}
