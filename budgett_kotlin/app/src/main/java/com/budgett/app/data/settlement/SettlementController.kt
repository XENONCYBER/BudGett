package com.budgett.app.data.settlement

import com.budgett.app.domain.Settlement
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*

data class SettlementState(val rows: List<Settlement> = emptyList(), val loading: Boolean = true, val error: String? = null)
class SettlementController(val uid: String, val name: String, val repository: SettlementRepository) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val mutable = MutableStateFlow(SettlementState())
    val state = mutable.asStateFlow()
    private val actionState = MutableStateFlow<Pair<Boolean, String?>>(false to null)
    val action = actionState.asStateFlow()
    private var job: Job? = null
    private var subscribers = 0
    // Called on the main thread by the inbox or a visible settlement screen.
    fun acquire() {
        subscribers++
        if (job?.isActive != true) retry()
    }
    fun release() {
        subscribers = (subscribers - 1).coerceAtLeast(0)
        if (subscribers == 0) { job?.cancel(); job = null }
    }
    fun retry() {
        job?.cancel()
        job = scope.launch {
            repository.observe(uid).catch { e -> mutable.update { it.copy(loading = false, error = e.message ?: "Settlements unavailable.") } }
                .collect { mutable.value = SettlementState(it, loading = false) }
        }
    }
    suspend fun perform(block: suspend () -> Unit): Boolean {
        if (actionState.value.first) return false
        actionState.value = true to null
        return try { withTimeout(60000) { block() }; true }
        catch (e: TimeoutCancellationException) { actionState.value = false to "Result uncertain. Refresh before retrying."; false }
        catch (e: CancellationException) { throw e }
        catch (e: Exception) { actionState.value = false to (e.message ?: "Action failed."); false }
        finally { if (actionState.value.first) actionState.value = false to null }
    }
    fun clear() { actionState.value = false to null }
    fun close() { scope.cancel() }
}
