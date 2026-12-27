package com.budgett.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.runtime.getValue
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalContext
import kotlinx.coroutines.delay
import com.google.firebase.firestore.FirebaseFirestore
import com.budgett.app.data.ledger.FirestorePersonalLedger
import com.budgett.app.data.ledger.LedgerController
import com.budgett.app.data.history.HistoryController
import com.budgett.app.data.history.FirestoreHistoryRepository
import com.budgett.app.data.people.PeopleController
import com.budgett.app.data.people.PeopleRepository
import com.budgett.app.data.settlement.*
import com.budgett.app.data.notifications.InboxController
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.budgett.app.session.SessionState
import com.budgett.app.session.SessionViewModel
import com.budgett.app.ui.auth.SessionScreen
import com.budgett.app.ui.settings.*
import com.budgett.app.ui.shell.BudgettApp
import com.budgett.app.ui.theme.BudgettTheme

class MainActivity : ComponentActivity() {
    private val session: SessionViewModel by viewModels { SessionViewModel.Factory(applicationContext) }

    override fun onCreate(savedInstanceState: Bundle?) {
        setTheme(R.style.Theme_Budgett)
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
        )
        setContent {
            BudgettTheme {
                val state by session.state.collectAsStateWithLifecycle()
                val action by session.action.collectAsStateWithLifecycle()
                val current = state
                if (current is SessionState.Ready) {
                    val context = LocalContext.current.applicationContext
                    key(current.user.uid, current.profile.displayName, current.profile.username) {
                        val controller = remember {
                            LedgerController(current.user.uid, current.profile.displayName,
                                FirestorePersonalLedger(FirebaseFirestore.getInstance()), context)
                        }
                        val history = remember {
                            HistoryController(current.user.uid, FirestoreHistoryRepository(FirebaseFirestore.getInstance()))
                        }
                        DisposableEffect(history) { onDispose { history.close() } }
                        val people = remember {
                            PeopleController(current.user.uid, current.profile.username, current.profile.displayName,
                                PeopleRepository(FirebaseFirestore.getInstance()))
                        }
                        DisposableEffect(people) { onDispose { people.close() } }
                        val settlements = remember {
                            SettlementController(current.user.uid, current.profile.displayName, SettlementRepository(FirebaseFirestore.getInstance()))
                        }
                        val inbox = remember { InboxController(context, current.user.uid, FirebaseFirestore.getInstance(), settlements) }
                        DisposableEffect(inbox, settlements) { onDispose { inbox.close(); settlements.close() } }
                        LaunchedEffect(inbox) {
                            // Let the signed-in shell render before starting auxiliary listeners.
                            withFrameNanos { }
                            delay(500)
                            inbox.start()
                        }
                        val owner = LocalLifecycleOwner.current
                        DisposableEffect(controller, owner) {
                            val observer = LifecycleEventObserver { _, event ->
                                if (event == Lifecycle.Event.ON_RESUME) controller.onResume()
                            }
                            owner.lifecycle.addObserver(observer)
                            onDispose { owner.lifecycle.removeObserver(observer); controller.close() }
                        }
                        val ledger by controller.state.collectAsStateWithLifecycle()
                        BudgettApp(controller, ledger, history, people, settlements, inbox, session, current.profile, session::signOut, action.busy, action.error)
                    }
                } else {
                    SessionScreen(state, action, session)
                }
            }
        }
    }
}
