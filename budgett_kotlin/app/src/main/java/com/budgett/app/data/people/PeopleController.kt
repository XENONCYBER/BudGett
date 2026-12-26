package com.budgett.app.data.people

import com.budgett.app.domain.*
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*

data class PeopleAction(val busy: Boolean = false, val message: String? = null)
class PeopleController(val uid: String, val username: String, val name: String, val repository: PeopleRepository) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val mutable = MutableStateFlow(PeopleSnapshot())
    val state = mutable.asStateFlow()
    private val actions = MutableStateFlow(PeopleAction())
    val action = actions.asStateFlow()
    private var observer: Job? = null
    private var users = 0
    fun acquire() {
        users++
        if (observer?.isActive != true) observer = scope.launch {
            repository.observe(uid).catch { e -> mutable.update { it.copy(loading = false, error = e.message ?: "People unavailable.") } }
                .collect { mutable.value = it }
        }
    }
    fun release() { users = (users - 1).coerceAtLeast(0); if (users == 0) { observer?.cancel(); observer = null } }
    fun retry() { observer?.cancel(); observer = null; if (users > 0) { users--; acquire() } }
    suspend fun perform(block: suspend () -> Unit): Boolean {
        if (actions.value.busy) return false
        actions.value = PeopleAction(busy = true)
        return try { withTimeout(60000) { block() }; true }
        catch (e: TimeoutCancellationException) {
            actions.value = PeopleAction(message = "Result uncertain. Refresh before retrying."); false
        } catch (e: CancellationException) { throw e }
        catch (e: Exception) { actions.value = PeopleAction(message = e.message ?: "Action failed."); false }
        finally { if (actions.value.busy) actions.value = PeopleAction() }
    }
    fun clear() { if (!actions.value.busy) actions.value = PeopleAction() }
    fun close() { scope.cancel() }
}
