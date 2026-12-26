package com.budgett.app.data.preferences

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.budgett.app.domain.DisplayCurrency
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.budgettPreferences by preferencesDataStore(name = "budgett_preferences")

data class BudgettPreferences(
    val currency: DisplayCurrency = DisplayCurrency.INR,
    val defaultAccountId: String? = null,
    val defaultCategoryId: String? = "food",
    val haptics: Boolean = true,
    val notifications: Boolean = true,
)

class PreferencesRepository(context: Context, private val uid: String) {
    private val store = context.applicationContext.budgettPreferences
    private inner class Keys {
        val currency = stringPreferencesKey("${uid}_currency")
        val account = stringPreferencesKey("${uid}_default_account")
        val category = stringPreferencesKey("${uid}_default_category")
        val haptics = booleanPreferencesKey("${uid}_haptics")
        val notifications = booleanPreferencesKey("${uid}_notifications")
    }
    private val keys = Keys()
    val preferences: Flow<BudgettPreferences> = store.data.map { p ->
        BudgettPreferences(
            DisplayCurrency.entries.find { it.name == p[keys.currency] } ?: DisplayCurrency.INR,
            p[keys.account], (p[keys.category] ?: "food").takeIf { it.isNotEmpty() }, p[keys.haptics] ?: true,
            p[keys.notifications] ?: true
        )
    }
    suspend fun update(value: BudgettPreferences) {
        store.edit { p ->
            p[keys.currency] = value.currency.name
            value.defaultAccountId?.let { p[keys.account] = it } ?: p.remove(keys.account)
            p[keys.category] = value.defaultCategoryId.orEmpty()
            p[keys.haptics] = value.haptics
            p[keys.notifications] = value.notifications
        }
    }
}
