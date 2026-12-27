package com.budgett.app.ui.settings

import android.graphics.BitmapFactory
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.budgett.app.data.ledger.*
import com.budgett.app.data.preferences.QuickTemplate
import com.budgett.app.domain.*
import com.budgett.app.session.*
import com.budgett.app.ui.theme.*
import com.google.firebase.storage.FirebaseStorage
import kotlinx.coroutines.*
import kotlinx.coroutines.tasks.await
import java.util.UUID

@Composable
private fun SettingsPage(title: String, back: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding().padding(BudgettSpace.screen),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        TextButton(onClick = back) { Text("Back") }
        Text(title, style = MaterialTheme.typography.headlineLarge)
        content()
    }
}

@Composable
private fun Avatar(profile: UserProfile, selected: Uri? = null) {
    val context = LocalContext.current
    val bitmap by produceState<android.graphics.Bitmap?>(null, selected, profile.avatarUrl) {
        value = withContext(Dispatchers.IO) {
            try {
                if (selected != null) {
                    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                    context.contentResolver.openInputStream(selected)?.use { BitmapFactory.decodeStream(it, null, bounds) }
                    var sample = 1
                    while (maxOf(bounds.outWidth, bounds.outHeight) / sample > 1024) sample *= 2
                    context.contentResolver.openInputStream(selected)?.use {
                        BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
                    }
                } else profile.avatarUrl?.let { url ->
                    val bytes = FirebaseStorage.getInstance().getReferenceFromUrl(url).getBytes(5L * 1024 * 1024).await()
                    BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                }
            } catch (e: CancellationException) { throw e }
            catch (_: Exception) { null }
        }
    }
    Box(Modifier.size(88.dp).clip(CircleShape).background(BudgettColors.Raised), contentAlignment = Alignment.Center) {
        val image = bitmap
        if (image != null) Image(image.asImageBitmap(), "Profile photo", Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
        else Text(profile.displayName.take(2).uppercase(), style = MaterialTheme.typography.titleLarge, color = BudgettColors.Accent)
    }
}

@Composable
fun ProfileHome(profile: UserProfile, session: SessionViewModel, signingOut: Boolean,
    error: String?, open: (String) -> Unit, signOut: () -> Unit) {
    var counts by remember(profile.uid) { mutableStateOf<Triple<Long, Long, Long>?>(null) }
    var failed by remember { mutableStateOf(false) }
    var refresh by remember { mutableIntStateOf(0) }
    LaunchedEffect(profile.uid, refresh) {
        failed = false
        try { counts = session.counts(profile.uid) }
        catch (e: CancellationException) { throw e }
        catch (_: Exception) { failed = true }
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(BudgettSpace.screen),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Profile", style = MaterialTheme.typography.headlineLarge)
        Surface(Modifier.fillMaxWidth(), shape = RoundedCornerShape(24.dp), color = BudgettColors.Raised) {
            Row(Modifier.padding(18.dp), horizontalArrangement = Arrangement.spacedBy(16.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Avatar(profile)
                Column {
                    Text(profile.displayName, style = MaterialTheme.typography.titleLarge)
                    Text("@${profile.username}", color = BudgettColors.SecondaryText)
                }
            }
        }
        val c = counts
        if (c != null) Text("${c.first} friends  ·  ${c.second} contacts  ·  ${c.third} transactions")
        else if (failed) TextButton(onClick = { refresh++ }) { Text("Counts unavailable · Retry") }
        else LinearProgressIndicator(Modifier.fillMaxWidth())
        listOf("Edit profile" to "settings/profile", "Manage accounts" to "accounts",
            "Defaults and preferences" to "settings/defaults", "Custom categories" to "settings/categories",
            "Quick transactions" to "settings/templates", "Notification settings" to "notifications/settings",
            "Change password" to "settings/password", "Local backup" to "settings/backup").forEach { (label, route) ->
            if (route != "settings/password" || (session.state.value as? SessionState.Ready)?.user?.hasPassword == true) {
                Surface(onClick = { open(route) }, modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp), color = BudgettColors.Surface) {
                    Row(Modifier.padding(horizontal = 18.dp, vertical = 14.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(label, style = MaterialTheme.typography.titleMedium)
                        Text("›", color = BudgettColors.Accent)
                    }
                }
            }
        }
        error?.let { Text(it, color = BudgettColors.Expense) }
        TextButton(onClick = signOut, enabled = !signingOut) { Text("Sign out") }
    }
}

@Composable
fun EditProfile(profile: UserProfile, session: SessionViewModel, back: () -> Unit) {
    val context = LocalContext.current
    val action by session.action.collectAsState()
    var name by rememberSaveable { mutableStateOf(profile.displayName) }
    var username by rememberSaveable { mutableStateOf(profile.username) }
    var photo by rememberSaveable { mutableStateOf<String?>(null) }
    var available by remember(username) { mutableStateOf<Boolean?>(null) }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) photo = uri.toString()
    }
    LaunchedEffect(username) {
        if (username != profile.username && SessionValidation.validUsername(username)) {
            delay(500)
            available = session.checkAvailable(username)
        }
    }
    LaunchedEffect(action.message) {
        if (action.message == "Profile updated.") { session.clearAction(); back() }
    }
    SettingsPage("Edit profile", back) {
        Avatar(profile, photo?.let(Uri::parse))
        OutlinedButton(onClick = { picker.launch(androidx.activity.result.PickVisualMediaRequest(
            ActivityResultContracts.PickVisualMedia.ImageOnly)) }) { Text("Choose photo") }
        if (photo != null) TextButton(onClick = { photo = null }) { Text("Discard photo selection") }
        OutlinedTextField(name, { name = it }, label = { Text("Display name") }, singleLine = true)
        OutlinedTextField(username, { username = SessionValidation.username(it).filter { c -> c.isLetterOrDigit() || c == '_' } },
            label = { Text("Username") }, singleLine = true)
        if (username != profile.username && SessionValidation.validUsername(username))
            Text(when (available) { true -> "Username available"; false -> "Username taken"; null -> "Checking availability…" })
        action.error?.let { Text(it, color = BudgettColors.Expense) }
        Button(enabled = !action.busy && name.trim().length >= 2 && SessionValidation.validUsername(username) &&
            (username == profile.username || available == true), onClick = {
            session.saveProfile(username, name, photo?.let(Uri::parse), context)
        }) { Text(if (action.busy) "Saving…" else "Save profile") }
    }
}

@Composable
fun PasswordSettings(session: SessionViewModel, back: () -> Unit) {
    val action by session.action.collectAsState()
    var current by remember { mutableStateOf("") }
    var next by remember { mutableStateOf("") }
    var confirm by remember { mutableStateOf("") }
    LaunchedEffect(action.message) {
        if (action.message == "Password updated.") { current = ""; next = ""; confirm = "" }
    }
    SettingsPage("Change password", back) {
        listOf(Triple("Current password", current, { v: String -> current = v }),
            Triple("New password", next, { v: String -> next = v }),
            Triple("Confirm password", confirm, { v: String -> confirm = v })).forEach { (label, value, change) ->
            OutlinedTextField(value, change, label = { Text(label) }, singleLine = true,
                visualTransformation = PasswordVisualTransformation(), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password))
        }
        action.error?.let { Text(it, color = BudgettColors.Expense) }
        action.message?.let { Text(it, color = BudgettColors.Income) }
        Button(enabled = !action.busy && current.isNotEmpty() && next.length >= 6 && next == confirm,
            onClick = { session.changePassword(current, next, confirm) }) { Text("Update password") }
    }
}

@Composable
fun DefaultsSettings(state: LedgerState, controller: LedgerController, back: () -> Unit) {
    val scope = rememberCoroutineScope()
    var menu by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    fun save(value: com.budgett.app.data.preferences.BudgettPreferences) {
        scope.launch {
            try { controller.savePreferences(value); error = null }
            catch (e: CancellationException) { throw e }
            catch (_: Exception) { error = "Unable to save preferences." }
        }
    }
    SettingsPage("Defaults and preferences", back) {
        val p = state.preferences
        @Composable fun choices(label: String, value: String, options: List<Pair<String, () -> Unit>>) {
            Box {
                OutlinedButton(onClick = { menu = label }) { Text("$label · $value") }
                DropdownMenu(menu == label, { menu = null }) {
                    options.forEach { (text, action) -> DropdownMenuItem(text = { Text(text) }, onClick = { menu = null; action() }) }
                }
            }
        }
        val account = state.accounts.find { it.id == p.defaultAccountId }
        choices("Default account", account?.name ?: "Automatic",
            listOf("Automatic" to { save(p.copy(defaultAccountId = null)) }) +
                state.accounts.map { a -> a.name to { save(p.copy(defaultAccountId = a.id)) } })
        val category = state.categories.find { it.id == p.defaultCategoryId && !it.archived }
        choices("Default category", category?.label ?: "Other", state.categories.filterNot { it.archived }.map { c ->
            c.label to { save(p.copy(defaultCategoryId = c.id)) }
        })
        choices("Currency", p.currency.name, DisplayCurrency.entries.map { c -> c.name to { save(p.copy(currency = c)) } })
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Haptic feedback", Modifier.weight(1f))
            Switch(p.haptics, { save(p.copy(haptics = it)) })
        }
        Text("Currency changes formatting only. Stored amounts remain unchanged.", color = BudgettColors.SecondaryText)
        error?.let { Text(it, color = BudgettColors.Expense) }
    }
}

private val palette = listOf("#C9AC72", "#8DC9A3", "#E59A90", "#7FA9E8", "#B69AE8", "#E3A66F")
private val icons = listOf("food", "transport", "shopping", "education", "groceries", "health", "travel", "other")

@Composable
fun CategorySettings(state: LedgerState, controller: LedgerController, back: () -> Unit) {
    val scope = rememberCoroutineScope()
    var editing by remember { mutableStateOf<Category?>(null) }
    var editor by remember { mutableStateOf(false) }
    var archive by remember { mutableStateOf<Category?>(null) }
    var name by remember { mutableStateOf("") }
    var icon by remember { mutableStateOf("other") }
    var color by remember { mutableStateOf(palette.first()) }
    var error by remember { mutableStateOf<String?>(null) }
    fun edit(c: Category?) {
        editing = c; name = c?.label.orEmpty(); icon = c?.icon ?: "other"; color = c?.color ?: palette.first()
        error = null; editor = true
    }
    if (editor) AlertDialog(onDismissRequest = { editor = false }, title = { Text("Category") },
        text = { Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(name, { name = it }, label = { Text("Name") }, singleLine = true)
            Text("Icon")
            Row(Modifier.horizontalScroll(rememberScrollState())) {
                icons.forEach { FilterChip(icon == it, { icon = it }, label = { Text(it) }) }
            }
            Text("Color")
            Row(Modifier.horizontalScroll(rememberScrollState())) {
                palette.forEach { FilterChip(color == it, { color = it }, label = { Text(it) }) }
            }
            error?.let { Text(it, color = BudgettColors.Expense) }
        } }, confirmButton = { TextButton(enabled = name.isNotBlank(), onClick = {
            scope.launch {
                try { controller.saveCategory(editing?.id, name, icon, color); editor = false }
                catch (e: CancellationException) { throw e }
                catch (e: Exception) { error = e.message ?: "Unable to save category." }
            }
        }) { Text("Save") } }, dismissButton = { TextButton(onClick = { editor = false }) { Text("Cancel") } })
    archive?.let { c -> AlertDialog(onDismissRequest = { archive = null }, title = { Text("Archive category?") },
        text = { Text("Existing transactions keep their category name.") },
        confirmButton = { TextButton(onClick = {
            scope.launch { try { controller.archiveCategory(c.id); archive = null }
                catch (e: CancellationException) { throw e }
                catch (e: Exception) { error = e.message ?: "Unable to archive."; archive = null } }
        }) { Text("Archive") } }, dismissButton = { TextButton(onClick = { archive = null }) { Text("Cancel") } }) }
    SettingsPage("Custom categories", back) {
        Button(onClick = { edit(null) }) { Text("Add category") }
        state.categories.filter { it.id.startsWith("custom_") && !it.archived }.forEach { c ->
            Surface(color = BudgettColors.Surface, modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        com.budgett.app.ui.ledger.FinanceGlyph(c.icon, c.color)
                        Text(c.label, style = MaterialTheme.typography.titleMedium)
                    }
                    Text("${c.icon} · ${c.color}", color = BudgettColors.SecondaryText)
                    Row {
                        TextButton(onClick = { edit(c) }) { Text("Edit") }
                        TextButton(onClick = { archive = c }) { Text("Archive") }
                    }
                }
            }
        }
        if (!editor) error?.let { Text(it, color = BudgettColors.Expense) }
    }
}

@Composable
fun TemplateSettings(state: LedgerState, controller: LedgerController, back: () -> Unit, edit: (String?) -> Unit) {
    val scope = rememberCoroutineScope()
    var deleting by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    deleting?.let { id -> AlertDialog(onDismissRequest = { deleting = null }, title = { Text("Delete quick transaction?") },
        confirmButton = { TextButton(onClick = {
            scope.launch {
                try { controller.removeTemplate(id); deleting = null }
                catch (e: CancellationException) { throw e }
                catch (_: Exception) { error = "Unable to delete."; deleting = null }
            }
        }) { Text("Delete") } }, dismissButton = { TextButton(onClick = { deleting = null }) { Text("Cancel") } }) }
    SettingsPage("Quick transactions", back) {
        Button(onClick = { edit(null) }) { Text("Add template") }
        if (state.templates.isEmpty()) Text("No quick transactions yet.")
        state.templates.forEach { t ->
            Surface(color = BudgettColors.Surface, modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp)) {
                    Text(t.title, style = MaterialTheme.typography.titleMedium)
                    Text("${formatMoney(t.amount, state.preferences.currency)} · ${t.type.wire} · Used ${t.usage} times")
                    Row {
                        TextButton(onClick = { edit(t.id) }) { Text("Edit") }
                        TextButton(onClick = { deleting = t.id }) { Text("Delete") }
                    }
                }
            }
        }
        error?.let { Text(it, color = BudgettColors.Expense) }
    }
}

@Composable
fun TemplateEditor(state: LedgerState, controller: LedgerController, id: String?, back: () -> Unit) {
    val original = state.templates.find { it.id == id }
    val operation = rememberSaveable { id ?: UUID.randomUUID().toString() }
    val scope = rememberCoroutineScope()
    var title by rememberSaveable { mutableStateOf(original?.title.orEmpty()) }
    var amount by rememberSaveable { mutableStateOf(original?.amount?.let { java.math.BigDecimal.valueOf(it.minor, 2).toPlainString() }.orEmpty()) }
    var type by rememberSaveable { mutableStateOf(original?.type ?: EntryType.EXPENSE) }
    var category by rememberSaveable { mutableStateOf(original?.category ?: state.preferences.defaultCategoryId ?: "other") }
    var account by rememberSaveable { mutableStateOf(original?.accountId) }
    var note by rememberSaveable { mutableStateOf(original?.note.orEmpty()) }
    var menu by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    SettingsPage(if (id == null) "Add template" else "Edit template", back) {
        if (id != null && original == null) Text("Template unavailable.")
        OutlinedTextField(title, { title = it }, label = { Text("Title") }, singleLine = true)
        OutlinedTextField(amount, { amount = it }, label = { Text("Amount") }, singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
        Row { EntryType.entries.forEach { t -> FilterChip(type == t, { type = t }, label = { Text(t.wire) }) } }
        Box {
            OutlinedButton(onClick = { menu = "category" }) { Text(state.categories.find { it.id == category }?.label ?: category) }
            DropdownMenu(menu == "category", { menu = null }) {
                state.categories.filterNot { it.archived }.forEach { c ->
                    DropdownMenuItem(text = { Text(c.label) }, onClick = { category = c.id; menu = null })
                }
            }
        }
        Box {
            OutlinedButton(onClick = { menu = "account" }) { Text(state.accounts.find { it.id == account }?.name ?: "Automatic account") }
            DropdownMenu(menu == "account", { menu = null }) {
                DropdownMenuItem(text = { Text("Automatic") }, onClick = { account = null; menu = null })
                state.accounts.forEach { a -> DropdownMenuItem(text = { Text(a.name) }, onClick = { account = a.id; menu = null }) }
            }
        }
        OutlinedTextField(note, { note = it }, label = { Text("Note") })
        error?.let { Text(it, color = BudgettColors.Expense) }
        Button(onClick = {
            val value = Money.parse(amount)
            if (title.isBlank() || value == null || value.minor <= 0) error = "Enter a title and positive amount."
            else scope.launch {
                try { controller.saveTemplate(QuickTemplate(operation, title, value, type, category, account, note)); back() }
                catch (e: CancellationException) { throw e }
                catch (e: Exception) { error = e.message ?: "Unable to save template." }
            }
        }) { Text("Save template") }
    }
}

@Composable
fun BackupSettings(controller: LedgerController, inbox: com.budgett.app.data.notifications.InboxController, back: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val backup = remember(controller, inbox) { controller.backup(inbox.store) }
    var pending by remember { mutableStateOf<String?>(null) }
    var message by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val export = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        if (uri != null) scope.launch {
            busy = true
            try {
                val json = backup.export()
                withContext(Dispatchers.IO) {
                    val stream = context.contentResolver.openOutputStream(uri) ?: error("Unable to open file.")
                    stream.bufferedWriter().use { it.write(json) }
                }
                message = "Local backup exported."
            } catch (e: CancellationException) { throw e }
            catch (e: Exception) { message = e.message ?: "Export failed." }
            finally { busy = false }
        }
    }
    val importPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) scope.launch {
            try {
                pending = withContext(Dispatchers.IO) {
                    val stream = context.contentResolver.openInputStream(uri) ?: error("Unable to open file.")
                    stream.use {
                        val output = java.io.ByteArrayOutputStream()
                        val buffer = ByteArray(8192)
                        while (true) {
                            val count = it.read(buffer)
                            if (count < 0) break
                            require(output.size() + count <= 2 * 1024 * 1024) { "Backup exceeds 2 MB." }
                            output.write(buffer, 0, count)
                        }
                        output.toString("UTF-8")
                    }
                }
            } catch (e: CancellationException) { throw e }
            catch (e: Exception) { message = e.message ?: "Unable to read backup." }
        }
    }
    pending?.let { json -> AlertDialog(onDismissRequest = { pending = null }, title = { Text("Import local backup?") },
        text = { Text("Settings in the file will replace this account's local preferences. Categories, templates and notifications are merged by ID. Cloud records are unchanged.") },
        confirmButton = { TextButton(onClick = {
            pending = null
            scope.launch {
                busy = true
                try { backup.importData(json); message = "Local backup imported." }
                catch (e: CancellationException) { throw e }
                catch (e: Exception) { message = e.message ?: "Import failed. You can retry the same file." }
                finally { busy = false }
            }
        }) { Text("Import") } }, dismissButton = { TextButton(onClick = { pending = null }) { Text("Cancel") } }) }
    SettingsPage("Local backup", back) {
        Text("Export settings, categories, quick transactions and this device's inbox. Backups may contain personal information.")
        Button(enabled = !busy, onClick = { export.launch("budgett-local-backup.json") }) { Text("Export backup") }
        OutlinedButton(enabled = !busy, onClick = { importPicker.launch(arrayOf("application/json", "text/plain")) }) { Text("Import backup") }
        message?.let { Text(it) }
    }
}
