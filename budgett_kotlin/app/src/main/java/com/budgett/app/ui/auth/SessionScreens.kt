package com.budgett.app.ui.auth

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import com.budgett.app.R
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import com.budgett.app.session.SessionAction
import com.budgett.app.session.SessionState
import com.budgett.app.session.SessionViewModel
import com.budgett.app.ui.theme.BudgettColors
import com.budgett.app.ui.theme.BudgettSpace

private enum class AuthPage { Welcome, SignIn, SignUp, Reset }

@Composable
fun SessionScreen(state: SessionState, action: SessionAction, model: SessionViewModel) {
    var page by rememberSaveable { mutableStateOf(AuthPage.Welcome) }
    fun go(next: AuthPage) { model.clearAction(); page = next }
    BackHandler(state is SessionState.SignedOut && page != AuthPage.Welcome) {
        go(if (page == AuthPage.SignIn) AuthPage.Welcome else AuthPage.SignIn)
    }
    Surface(Modifier.fillMaxSize(), color = BudgettColors.Background) {
        Column(
            Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState())
                .padding(BudgettSpace.screen),
            verticalArrangement = Arrangement.spacedBy(BudgettSpace.lg),
        ) {
            Spacer(Modifier.height(BudgettSpace.xl))
            when (state) {
                SessionState.Restoring -> {
                    CircularProgressIndicator()
                    Text("Restoring your session…")
                }
                SessionState.NotConfigured -> {
                    Text("Budgett", style = MaterialTheme.typography.headlineLarge)
                    Text("Connect a test Firebase project to use sign-in on this build.")
                    Text("Add the Android configuration file to the app module and rebuild.",
                        color = BudgettColors.SecondaryText)
                }
                is SessionState.ProfileUnavailable -> {
                    Text("Profile unavailable", style = MaterialTheme.typography.headlineLarge)
                    Text(state.message)
                    Button(onClick = model::retry) { Text("Retry") }
                    TextButton(onClick = model::signOut, enabled = !action.busy) { Text("Sign out") }
                    Feedback(action)
                }
                is SessionState.NeedsProfile -> ProfileSetup(action, model)
                SessionState.SignedOut -> when (page) {
                    AuthPage.Welcome -> {
                        Column(Modifier.fillMaxWidth().background(Brush.linearGradient(listOf(
                            MaterialTheme.colorScheme.primaryContainer, BudgettColors.Raised)), RoundedCornerShape(32.dp))
                            .padding(28.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            Image(painterResource(R.drawable.budgett_splash_logo), null, Modifier.size(76.dp))
                            Text("Budgett", style = MaterialTheme.typography.displayLarge)
                            Text("Your budget, in one place.", style = MaterialTheme.typography.titleMedium,
                                color = BudgettColors.SecondaryText)
                        }
                        GoogleSignInButton(!action.busy, model::signInWithGoogle)
                        Button(enabled = !action.busy, onClick = { go(AuthPage.SignIn) }, modifier = Modifier.fillMaxWidth()) { Text("Sign in with email") }
                        TextButton(enabled = !action.busy, onClick = { go(AuthPage.SignUp) }, modifier = Modifier.fillMaxWidth()) { Text("Create account") }
                        Feedback(action)
                    }
                    else -> AuthForm(page, action, model, ::go)
                }
                is SessionState.Ready -> Unit
            }
        }
    }
}

@Composable
private fun AuthForm(page: AuthPage, action: SessionAction, model: SessionViewModel, go: (AuthPage) -> Unit) {
    var email by rememberSaveable { mutableStateOf("") }
    // Passwords remain in memory for this screen only.
    var password by remember { mutableStateOf("") }
    var confirmation by remember { mutableStateOf("") }
    var visible by remember { mutableStateOf(false) }
    LaunchedEffect(page) {
        password = ""
        confirmation = ""
        visible = false
    }
    TextButton(onClick = { go(if (page == AuthPage.SignIn) AuthPage.Welcome else AuthPage.SignIn) }) { Text("Back") }
    Text(when (page) {
        AuthPage.SignIn -> "Sign in"
        AuthPage.SignUp -> "Create account"
        else -> "Reset password"
    }, style = MaterialTheme.typography.headlineLarge)
    if (page != AuthPage.Reset) GoogleSignInButton(!action.busy, model::signInWithGoogle)
    OutlinedTextField(email, { email = it }, label = { Text("Email") }, singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email), modifier = Modifier.fillMaxWidth())
    if (page != AuthPage.Reset) {
        OutlinedTextField(password, { password = it }, label = { Text("Password") }, singleLine = true,
            visualTransformation = if (visible) VisualTransformation.None else PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password), modifier = Modifier.fillMaxWidth(),
            trailingIcon = { TextButton(onClick = { visible = !visible }) { Text(if (visible) "Hide" else "Show") } })
        if (page == AuthPage.SignUp) {
            OutlinedTextField(confirmation, { confirmation = it }, label = { Text("Confirm password") }, singleLine = true,
                visualTransformation = if (visible) VisualTransformation.None else PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password), modifier = Modifier.fillMaxWidth())
        }
    }
    Feedback(action)
    Button(onClick = {
        when (page) {
            AuthPage.SignIn -> model.signIn(email, password)
            AuthPage.SignUp -> model.signUp(email, password, confirmation)
            AuthPage.Reset -> model.resetPassword(email)
            AuthPage.Welcome -> Unit
        }
    }, enabled = !action.busy, modifier = Modifier.fillMaxWidth()) {
        Text(if (action.busy) "Please wait…" else if (page == AuthPage.Reset) "Send reset email" else if (page == AuthPage.SignUp) "Create account" else "Sign in")
    }
    if (page == AuthPage.SignIn) {
        TextButton(onClick = { go(AuthPage.Reset) }, enabled = !action.busy) { Text("Forgot password?") }
        TextButton(onClick = { go(AuthPage.SignUp) }, enabled = !action.busy) { Text("Create account") }
    }
}

@Composable
private fun ProfileSetup(action: SessionAction, model: SessionViewModel) {
    var username by rememberSaveable { mutableStateOf("") }
    var displayName by rememberSaveable { mutableStateOf("") }
    Text("Set up your profile", style = MaterialTheme.typography.headlineLarge)
    Text("Your username helps friends find you.", color = BudgettColors.SecondaryText)
    OutlinedTextField(displayName, { displayName = it; model.clearAction() },
        label = { Text("Display name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
    OutlinedTextField(username, { username = it; model.clearAction() },
        label = { Text("Username") }, singleLine = true, modifier = Modifier.fillMaxWidth())
    TextButton(onClick = { model.checkUsername(username) }, enabled = !action.busy) { Text("Check availability") }
    Feedback(action)
    Button(onClick = { model.createProfile(username, displayName) }, enabled = !action.busy,
        modifier = Modifier.fillMaxWidth()) { Text(if (action.busy) "Please wait…" else "Continue") }
    TextButton(onClick = model::signOut, enabled = !action.busy) { Text("Sign out") }
}

@Composable
private fun Feedback(action: SessionAction) {
    action.error?.let { Text(it, color = BudgettColors.Expense) }
    action.message?.let { Text(it, color = BudgettColors.Income) }
}
