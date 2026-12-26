package com.budgett.app.data.ledger

import android.content.Context
import com.budgett.app.data.preferences.*
import com.budgett.app.domain.*
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*
import java.time.YearMonth
import java.time.ZoneId

data class LedgerState(
    val accounts: List<Account> = emptyList(), val recent: List<PersonalTransaction> = emptyList(),
    val accountsLoaded: Boolean = false, val recentLoaded: Boolean = false,
    val cached: Boolean = false, val pending: Boolean = false, val error: String? = null,
    val monthIncome: Money? = null, val monthExpense: Money? = null,
    val monthError: String? = null, val monthCached: Boolean = false, val busy: Boolean = false, val message: String? = null,
    val preferences: BudgettPreferences = BudgettPreferences(),
    val templates: List<QuickTemplate> = emptyList(), val categories: List<Category> = builtInCategories,
)

class LedgerController(
    val uid: String, val name: String, val repository: PersonalLedgerRepository, context: Context,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val preferences = PreferencesRepository(context, uid)
    private val catalog = LocalCatalog(context, uid)
    private val summaryCache = MonthSummaryCache(context)
    private var activeMonthKey: String? = null
    private val mutable = MutableStateFlow(LedgerState())
    val state = mutable.asStateFlow()
    private var accountJob: Job? = null
    private var recentJob: Job? = null
    private var monthJob: Job? = null
    private var accountsCached = false
    private var recentCached = false
    private var accountsPending = false
    private var recentPending = false

    init {
        scope.launch { preferences.preferences.catch { }.collect { p -> mutable.update { it.copy(preferences = p) } } }
        scope.launch { catalog.quick.catch { }.collect { q -> mutable.update { it.copy(templates = q.sortedByDescending { t -> t.usage }) } } }
        scope.launch { catalog.categories.catch { }.collect { c -> mutable.update { it.copy(categories = builtInCategories + c) } } }
        retry()
    }
    private fun status() = mutable.update { it.copy(cached = accountsCached || recentCached, pending = accountsPending || recentPending) }
    fun retry() {
        accountJob?.cancel()
        recentJob?.cancel()
        accountJob = scope.launch {
            repository.observeAccounts(uid).catch { e -> mutable.update { it.copy(error = e.message ?: "Accounts unavailable.") } }
                .collect { page ->
                    accountsCached = page.cached; accountsPending = page.pending
                    mutable.update { it.copy(accounts = page.items, accountsLoaded = true) }; status()
                }
        }
        recentJob = scope.launch {
            var previous: List<PersonalTransaction>? = null
            repository.observeRecent(uid).catch { e -> mutable.update { it.copy(error = e.message ?: "Activity unavailable.") } }
                .collect { page ->
                    recentCached = page.cached; recentPending = page.pending
                    mutable.update { it.copy(recent = page.items, recentLoaded = true) }; status()
                    if (previous != page.items || !page.cached) {
                        if (previous != page.items || mutable.value.monthIncome == null) refreshMonth()
                        previous = page.items
                    }
                }
        }
        refreshMonth()
    }
    private fun refreshMonth() {
        monthJob?.cancel()
        monthJob = scope.launch {
            try {
                val zone = ZoneId.systemDefault()
                val month = YearMonth.now(zone)
                val key = "$uid|$month|$zone"
                if (activeMonthKey != key) {
                    activeMonthKey = key
                    mutable.update { it.copy(monthIncome = null, monthExpense = null, monthCached = false) }
                }
                if (mutable.value.monthIncome == null) {
                    val cached = runCatching { summaryCache.read(key) }.getOrNull()
                    if (cached != null) mutable.update {
                        it.copy(monthIncome = Money(cached.income), monthExpense = Money(cached.expense), monthCached = true)
                    }
                }
                // Coalesce initial cache/server snapshots and rapid ledger updates.
                delay(500)
                val (start, end) = FinanceMath.monthBounds(month, zone)
                val (income, expense) = withContext(Dispatchers.IO) {
                    val rows = repository.month(uid, start, end)
                    var income = 0L
                    var expense = 0L
                    rows.forEach {
                        if (it.amount.minor >= 0) income = Math.addExact(income, it.amount.minor)
                        else expense = Math.addExact(expense, Math.negateExact(it.amount.minor))
                    }
                    income to expense
                }
                mutable.update { it.copy(monthIncome = Money(income), monthExpense = Money(expense), monthError = null, monthCached = false) }
                runCatching { summaryCache.write(key, CachedMonth(income, expense)) }
            } catch (e: CancellationException) { throw e }
            catch (e: Exception) { mutable.update { it.copy(monthError = "Monthly totals unavailable until connected.") } }
        }
    }
    suspend fun perform(block: suspend () -> Unit): Boolean {
        if (mutable.value.busy) return false
        mutable.update { it.copy(busy = true, message = null) }
        return try {
            withTimeout(60000) { block() }
            true
        } catch (e: TimeoutCancellationException) {
            mutable.update { it.copy(message = "The result is uncertain. Retry the same operation after reconnecting.") }
            false
        } catch (e: CancellationException) { throw e }
        catch (e: Exception) {
            mutable.update { it.copy(message = e.localizedMessage ?: "Unable to save. Please retry.") }
            false
        } finally { mutable.update { it.copy(busy = false) } }
    }
    fun onResume() {
        val zone = ZoneId.systemDefault()
        val key = "$uid|${YearMonth.now(zone)}|$zone"
        if (key != activeMonthKey || mutable.value.monthError != null) refreshMonth()
    }
    fun refreshTotals() { refreshMonth() }
    fun clearMessage() { mutable.update { it.copy(message = null, error = null) } }
    suspend fun savePreferenceAccount(id: String?) {
        preferences.update(state.value.preferences.copy(defaultAccountId = id))
    }
    suspend fun finishTemplate(draft: PersonalDraft, templateId: String?, operation: String, save: Boolean) {
        if (templateId != null) catalog.used(templateId, operation)
        if (save) catalog.add(draft)
    }
    suspend fun addCategory(name: String) = catalog.addCategory(name)
    suspend fun removeTemplate(id: String) = catalog.remove(id)
    fun backup(inbox: com.budgett.app.data.notifications.InboxStore) = LocalBackup(preferences, catalog, inbox)
    suspend fun savePreferences(value: BudgettPreferences) { preferences.update(value) }
    suspend fun saveCategory(id: String?, name: String, icon: String, color: String) =
        catalog.saveCategory(id, name, icon, color)
    suspend fun archiveCategory(id: String) = catalog.archiveCategory(id)
    suspend fun saveTemplate(template: QuickTemplate) = catalog.saveTemplate(template)
    suspend fun setNotifications(enabled: Boolean) {
        preferences.update(state.value.preferences.copy(notifications = enabled))
    }
    fun close() { scope.cancel() }
}
