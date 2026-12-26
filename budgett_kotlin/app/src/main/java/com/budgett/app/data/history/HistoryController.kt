package com.budgett.app.data.history

import com.budgett.app.domain.*
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*
import java.time.*

data class HistoryLoad(
    val rows: List<HistoryRow> = emptyList(), val loading: Boolean = false,
    val complete: Boolean = false, val error: String? = null,
)
class HistoryController(val uid: String, val repository: HistoryRepository) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val activityState = MutableStateFlow(HistoryLoad())
    private val statsState = MutableStateFlow(HistoryLoad())
    val activity = activityState.asStateFlow()
    val stats = statsState.asStateFlow()
    private var activityJob: Job? = null
    private var statsJob: Job? = null
    private val cache = LinkedHashMap<String, List<HistoryRow>>(6, 0.75f, true)
    private fun key(window: DateWindow, settlements: Boolean) = "$uid|$window|$settlements"
    private fun cached(key: String) = synchronized(cache) { cache[key] }
    private fun save(key: String, rows: List<HistoryRow>) = synchronized(cache) {
        cache[key] = rows
        while (cache.size > 5) cache.remove(cache.keys.first())
    }
    private suspend fun load(window: DateWindow, settlements: Boolean, target: MutableStateFlow<HistoryLoad>, force: Boolean) {
        val key = key(window, settlements)
        if (!force) cached(key)?.let { target.value = HistoryLoad(it, complete = true); return }
        val previous = cached(key).orEmpty()
        target.value = HistoryLoad(previous, loading = true)
        val rows = mutableListOf<HistoryRow>()
        var cursor: HistoryCursor? = null
        var pages = 0
        try {
            do {
                currentCoroutineContext().ensureActive()
                val page = repository.page(uid, window, settlements, cursor)
                rows += page.rows
                cursor = page.next
                pages++
                require(rows.size <= 100000) { "This range is too large. Select a shorter range." }
                if (pages % 5 == 0 && cursor != null) target.value = HistoryLoad(rows.toList(), loading = true)
            } while (cursor != null)
            currentCoroutineContext().ensureActive()
            val complete = rows.toList()
            save(key, complete)
            target.value = HistoryLoad(complete, complete = true)
        } catch (e: CancellationException) { throw e }
        catch (e: Exception) {
            target.value = HistoryLoad(if (rows.isEmpty()) previous else rows.toList(),
                error = e.localizedMessage ?: "History is unavailable. Check your connection.")
        }
    }
    fun activity(month: YearMonth, force: Boolean = false) {
        activityJob?.cancel()
        activityJob = scope.launch { load(HistoryDates.month(month, ZoneId.systemDefault()), true, activityState, force) }
    }
    fun stats(window: DateWindow, force: Boolean = false) {
        statsJob?.cancel()
        statsJob = scope.launch { load(window, false, statsState, force) }
    }
    fun close() { scope.cancel() }
}
