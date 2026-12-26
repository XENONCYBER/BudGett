package com.budgett.app.data.preferences

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.first

private val Context.summaryStore by preferencesDataStore(name = "budgett_month_summary")
data class CachedMonth(val income: Long, val expense: Long)

class MonthSummaryCache(context: Context) {
    private val store = context.applicationContext.summaryStore
    private val identity = stringPreferencesKey("identity")
    private val income = longPreferencesKey("income")
    private val expense = longPreferencesKey("expense")
    suspend fun read(key: String): CachedMonth? {
        val p = store.data.first()
        if (p[identity] != key) return null
        return CachedMonth(p[income] ?: return null, p[expense] ?: return null)
    }
    suspend fun write(key: String, value: CachedMonth) {
        store.edit { p ->
            p[identity] = key
            p[income] = value.income
            p[expense] = value.expense
        }
    }
}
