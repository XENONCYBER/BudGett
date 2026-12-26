package com.budgett.app.navigation

enum class BudgettDestination(val route: String, val label: String) {
    Home("home", "Home"),
    People("people", "People"),
    Activity("activity", "Activity"),
    Stats("stats", "Stats"),
    Profile("profile", "Profile");

    companion object {
        fun fromRoute(route: String?): BudgettDestination? =
            entries.firstOrNull { it.route == route }
    }
}

const val NEW_TRANSACTION_ROUTE = "transaction/new"
