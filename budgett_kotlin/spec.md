# Budgett Android migration specification

## 1. Purpose and approval boundary

Build an Android-only version of Budgett in Kotlin with Jetpack Compose. Preserve the existing budgeting, account, people, shared-expense and settlement workflows, and adopt the **Minimal premium finance** visual direction (Option C). The result should feel fast on ordinary Android phones and remain compatible with existing Budgett data.

**Status — specification only, awaiting approval.** This document is the proposed implementation contract. No Android project, application code, backend changes, deployment or data migration is authorized by creating this document. The existing Expo project remains the reference implementation and continues to work independently.

### Scope

- Android phone app, with responsive layouts for larger screens.
- Email/password authentication, profile setup and editing, accounts, personal transactions, categories, quick transactions, activity, statistics, friends, local contacts, shared transactions, settlements, notifications and preferences.
- Preserve the Firebase project and existing Firestore/Storage data formats where practical. Use the native Firebase Android SDK.
- Design and implement a coherent Compose design system, reusable components, navigation, state management, offline-aware loading and release measurement.
- Include automated tests, manual acceptance checks and a release transition plan.

### Outside the initial implementation

- iOS, web, cross-platform shared UI, a backend replacement, bank feeds, payment processing, new budgeting rules and new social features.
- Widgets, biometric app lock, scheduled reminders and push delivery are optional future work. The current notification preference screen alone does not establish a push service.
- No bulk rewrite of production documents or automatic removal of the React Native app. Any schema change or release requires a separately reviewed decision.

## 2. Source inventory and reference behavior

The existing app uses Expo Router, React Native, Zustand, Firebase JS SDK, AsyncStorage, Reanimated, SVG and MaterialCommunityIcons. Its native Android package setting is `com.budgett.app` in `app.json`. The production EAS profile currently requests an APK. The new project should be isolated under `budgett_kotlin/` so the old app can continue running.

| Reference area | Existing files | Migration responsibility |
| --- | --- | --- |
| Entry and navigation | `app/_layout.tsx`, `app/(auth)/_layout.tsx`, `app/(tabs)/_layout.tsx` | App shell, session restoration, route decisions, tabs and back stack |
| Authentication | `app/(auth)/welcome.tsx`, `login.tsx`, `signup.tsx`, `profile-setup.tsx`, `store/auth-store.ts`, `store/user-store.ts` | Sign-in, registration, password reset/change, profile lookup and setup |
| Dashboard | `app/(tabs)/index.tsx`, `components/ui/WalletCard.tsx`, `store/quick-transaction-store.ts` | Balance, accounts, monthly totals, recent activity, quick entry |
| Activity | `app/(tabs)/activity.tsx`, `components/activity/MonthPicker.tsx`, `components/transaction/TransactionCard.tsx` | Month navigation, filters, search, grouped history, export |
| Transactions | `app/transaction/create.tsx`, `app/transaction/[id].tsx`, `components/transaction/SplitOptionModal.tsx`, `store/transaction-store.ts` | Create, edit, delete, splits and linked records |
| Statistics | `app/(tabs)/stats.tsx`, `components/charts/PieChart.tsx`, `components/charts/SpendingChart.tsx`, `app/category/[key].tsx` | Time ranges, income/expense views, charts, category detail, monthly history |
| People | `app/(tabs)/friends.tsx`, `app/person/[id].tsx`, `store/friends-store.ts`, `store/contacts-store.ts`, `store/shared-transaction-store.ts` | Friend search/requests, contacts, balances and person history |
| Settlement | `app/settle/index.tsx`, `app/settle/[friendId].tsx` | Requests, recorded payments, pending/history and decisions |
| Notifications | `app/notifications.tsx`, `store/notification-store.ts`, `app/settings/notifications.tsx` | Local inbox, unread counts, search, read/delete and preferences |
| Settings | `app/(tabs)/profile.tsx`, `app/settings.tsx`, `app/settings/*` | Profile, accounts, defaults, currency, categories, templates, sign-out |
| Design | `constants/theme.ts`, `components/ui/*`, `components/navigation/FloatingTabBar.tsx` | Existing labels, icon meanings and interactions; new visual system replaces styling |
| Persistence | `config/firebase.ts`, `store/*.ts` | Existing document fields, dates, local preferences and subscription lifecycle |

The current profile tab and separate settings route overlap. The new design will expose one coherent Profile/Settings destination while retaining access to every setting. Some current UI labels suggest notification delivery or approval behavior that the code does not fully implement. Resolve the discrepancies in sections 7 and 10 before claiming parity.

## 3. Architecture and project layout

### Technology choices

- Kotlin, Gradle Kotlin DSL, Android Studio and Jetpack Compose with Material 3 primitives and a custom Budgett theme.
- Single activity with Navigation Compose and typed route arguments where supported.
- ViewModels expose immutable `StateFlow<UiState>`. Compose collects state with lifecycle awareness. User actions enter through explicit event handlers.
- Repository interfaces isolate Firebase Auth, Firestore, Storage and local preferences. Use coroutines and Flow for asynchronous work. Dispose listeners when their owning scope ends.
- Firebase Android SDK via its BoM. Use only the products required for Auth, Firestore and profile photo storage. Native Firestore provides disk persistence by default on Android.
- DataStore for settings, custom categories, quick templates and local notification history. Room is optional only if queryable local data becomes necessary. Avoid introducing a second source of truth for balances.
- Prefer Compose Canvas for charts, Compose vector icons for common symbols, and a curated icon mapping for legacy names. Avoid a large icon font when a small vector set suffices.
- Android photo picker for profile images, Storage SDK for upload, Storage Access Framework for export destinations or Android sharing where appropriate.
- Release optimization and resource shrinking, Android App Bundle for Play distribution, APK for direct testing.

Choose compatible stable versions when implementation starts and record them in a version catalog. Set the minimum Android version after checking target users and library support. A proposed starting point is API 26. Set the target SDK to the applicable store requirement at release time.

### Proposed directory tree

```text
budgett_kotlin/
  spec.md
  settings.gradle.kts
  build.gradle.kts
  gradle/libs.versions.toml
  app/
    build.gradle.kts
    src/main/
      AndroidManifest.xml
      java/com/budgett/app/
        BudgettApplication.kt
        MainActivity.kt
        app/                 app shell, dependency wiring
        navigation/          routes, graph, session gates
        domain/model/        Kotlin models and money types
        domain/usecase/      transaction, split, settlement operations
        data/firebase/       SDK adapters and document mapping
        data/repository/     repository implementations
        data/local/          DataStore serializers and migration
        ui/theme/            colors, type, spacing, motion
        ui/components/       reusable Compose components
        ui/auth/
        ui/dashboard/
        ui/activity/
        ui/transaction/
        ui/accounts/
        ui/statistics/
        ui/people/
        ui/settlements/
        ui/notifications/
        ui/settings/
      res/                   launcher, splash, strings, vectors
    src/test/                JVM tests
    src/androidTest/         Compose and integration tests
```

This tree describes future files. It does not create them now. Start with one app module and clear package boundaries. Split Gradle modules only if build time or team ownership warrants it.

### State and ownership

- Session state has restoring, signed-out, needs-profile and signed-in states. Render a stable splash only while restoring the local session. Never hold the entire UI for every data stream.
- Screen state distinguishes initial loading, loaded content, empty content, stale/offline content and recoverable errors. Refresh and mutation progress are separate from initial loading.
- Keep form drafts in ViewModels or saved state as appropriate. Preserve input across rotation and process recreation where feasible. Do not persist passwords or sensitive form text in saved state.
- Repositories own query lifetimes and share streams where multiple screens need the same data. Clear user-scoped state when the session changes. Ignore responses belonging to a previous session.
- Use stable IDs for lists and immutable collections for UI state. Collect only the state required by each screen. Keep formatting and aggregation outside composable rendering.

## 4. Visual design — Minimal premium finance

### Direction

Use near-black backgrounds, off-white typography, muted gold for primary actions and restrained green/red for financial direction. Favor clear hierarchy, fine dividers and generous space. Retain recognizable Budgett identity while replacing the current lavender, heavily rounded, staggered Material Expressive styling. The tokens below are proposed design values to implement consistently.

| Token | Proposed dark value | Usage |
| --- | --- | --- |
| Background | `#0A0A0B` | App canvas |
| Surface | `#161618` | Cards and grouped rows |
| Raised surface | `#202023` | Sheets, focused controls |
| Divider | `#303034` | Hairlines and card borders |
| Text primary | `#F3F1EB` | Titles, amounts |
| Text secondary | `#AAA8A2` | Supporting information |
| Text muted | `#817F7A` | Timestamps, hints |
| Accent | `#C9AC72` | Primary action, selection |
| On accent | `#17130B` | Text on filled gold buttons |
| Income | `#8DC9A3` | Positive amounts and labels |
| Expense | `#E59A90` | Negative amounts and destructive labels |
| Warning | `#D8B66A` | Pending states |

Colors must be checked for contrast in real components. Add an optional light theme with separately tested semantic tokens. Default to dark for continuity. Do not enable wallpaper-derived colors by default because they would change the chosen gold identity.

### Typography and layout

- Use Android system typography initially to avoid loading bundled font weights. Consider an optional bundled font only after comparing the visual result and release size.
- Hero balance 36–44 sp, medium/semibold with tabular figures where available. Screen titles 24–28 sp, section titles 18–20 sp, row titles 16 sp, supporting text 14 sp, captions 12 sp.
- Use 4, 8, 12, 16, 24 and 32 dp spacing. Typical screen inset 20 dp. Use 12–16 dp card radii, 20–24 dp sheet corners and pill controls sparingly.
- Prefer thin separators and modest tonal differences. Avoid deep shadows, constant gradients and blur. Category color appears in a small icon or chart mark; financial sign and labels remain readable without color.
- Respect font scaling, display cutouts, system bars, keyboard insets, landscape and right-to-left layout. Provide at least 48 dp interactive targets, accessible names and meaningful state descriptions.
- On tablets, consider a navigation rail and list/detail panes. Use a single pane on phones. Keep important actions reachable at large text sizes.

### Motion and interaction

- Show balance and primary actions immediately. Use short 150–250 ms transitions for state changes and sheet movement.
- Use subtle press feedback and optional haptics for save and selection. Respect system animation settings. Avoid entrance animations that delay content.
- Animate chart transitions when useful and provide a text summary. Do not animate every incoming row or continuously animate amounts.
- Use standard Android back behavior, including predictive back where supported. Prompt before discarding a materially edited form.
- Provide loading, empty, error, offline, disabled, pressed, selected and focused variants for each reusable component.

### Reusable components

- `BudgettScaffold`, top app bar, bottom navigation, navigation rail, screen padding and system insets.
- Balance hero, account card, compact metric tile, transaction row, date section, person row, avatar with initials fallback, category icon and status badge.
- Primary/secondary/destructive buttons, icon buttons, text fields, amount field, chips, segmented controls, searchable picker, confirmation dialog and modal sheet.
- Chart legend, donut and bar charts with accessible summaries; date/month picker and empty/error placeholders.
- Central money formatter, date formatter, icon registry, loading indicators and snackbar host. Preserve semantic labels for screen readers.

## 5. Navigation and screen interactions

### App shell and session

1. On launch restore the Firebase Auth session. Display a native splash while restoring it. Mount the navigation host early and route only after session state is known.
2. Signed-out users see Welcome. Signed-in users with a confirmed profile go to Home. A confirmed missing profile opens Profile Setup. A failed profile read shows retry/offline state and must not be interpreted as a missing profile.
3. Load the profile once per session. Start accounts and a small recent activity page for Home. Show cached content where available. Load additional streams on entering the relevant feature, with shared repositories to avoid duplicate listeners.
4. Use five destinations in the bottom bar — Home, People, Activity, Stats and Profile. Keep each tab's scroll position and filter state when switching tabs. Provide a prominent Add action opening New Transaction.
5. Detail screens, settings and sheets use the back stack. System back closes the top sheet first, then returns to the prior screen. Restore a sensible destination after process recreation. Validate route IDs and handle missing/deleted records with a return action.
6. Sign-out asks for confirmation, stops active user streams, clears in-memory user data and returns to Welcome. Keep device preferences according to the account-local policy in section 8.

### Welcome, sign-in, sign-up and profile setup

Reference — `app/(auth)/*`, `store/auth-store.ts`, `store/user-store.ts`.

- Welcome presents the Budgett identity and Sign In / Create Account actions.
- Sign In accepts email and password, validates required fields and email format, allows password visibility and submits once. Show inline errors and a progress state. Forgot Password uses the entered email, sends the reset request and shows success or failure.
- Sign Up accepts email, password and confirmation. Validate email, minimum password length and matching confirmation. On success go to profile setup if no profile exists. Back returns to sign-in.
- Profile Setup collects display name and unique username. Normalize username to lowercase, allow letters, digits and underscore, 3–20 characters. Show availability and recheck at submission. Persist the profile with email, avatar color, creation time and initial stats. Do not create a second profile on retry.
- The current profile store contains default account definitions but does not establish that every registration creates them. Inspect the actual setup behavior before implementing automatic creation. If no account exists, guide the user to Add Account before saving a transaction.
- Handle canceled operations, duplicate submissions, network errors and session changes. Never leave a spinner indefinitely.

### Home dashboard

Reference — `app/(tabs)/index.tsx`.

- Header shows profile/avatar and opens Notifications via the bell with unread badge.
- Hero shows total balance across accounts, formatted in the selected currency. Show income and expense for the current local calendar month with clear labels. Sum signed transaction amounts consistently.
- Account carousel shows account name, type/icon and balance. Provide a clear route to account management. Empty accounts state offers Add Account.
- Quick actions open quick transactions, settlements and statistics where available. Quick transaction selection creates the corresponding transaction using its preset account or the configured/default fallback. Show confirmation only after completion; record usage once.
- Recent activity shows up to 20 entries ordered by transaction date, grouped by day with category icon, title, account/participants where relevant and signed amount. Tap opens Transaction Detail. See All opens Activity.
- Render skeletons only for missing data. Cached balances and rows remain usable while refreshing. Avoid re-sorting full history on every update.

### Activity and export

Reference — `app/(tabs)/activity.tsx`, `components/activity/MonthPicker.tsx`.

- Display transactions and settlements together, ordered by effective date. Date groups show day label and expense subtotal. Use virtualized rows with stable keys.
- A horizontal month picker selects the month and shows income/expense totals. Include the current month even when empty. Keep the selected month centered where practical.
- Search titles and category labels. Type chips support All, Expenses, Income and Settlements. Time filters support all, today, week, month, year and custom range; category selection and min/max amount are available in advanced filters.
- Combine filters predictably with the selected month. Define local-time inclusive date boundaries, validate range order and amount bounds, and show active filter count. Apply/Reset/Cancel must have distinct effects.
- Tapping a transaction opens detail. Settlement rows open the relevant settlement view. Show clear empty states for no activity and no matches, with a clear-filters action.
- Export the filtered activity to a CSV using the current displayed scope. Include date, title, type, category, amount and relevant account/settlement information. Escape commas, quotes and newlines correctly. Provide a file save/share flow with cancellation and failure feedback. Verify the existing export columns and order against the reference before declaring parity.
- Pagination must preserve search/filter correctness. If a query needs history beyond loaded pages, fetch matching pages or explicitly label the loaded scope. Never present a partial result as complete.

### New Transaction and split sheet

Reference — `app/transaction/create.tsx`, `components/transaction/SplitOptionModal.tsx`.

- Form includes Expense/Income, title, positive amount, category, payment account, optional note and optional people for expenses. The current app uses the current time for new transactions. Preserve that default; a date picker would be a deliberate enhancement.
- Initialize from configured category/account defaults, then fall back to an available account and Other category. Check that the selected account still exists before saving.
- Category picker includes built-in and custom categories. Account picker displays names and balances. Search and select friends and contacts separately, with selected chips and removal.
- Split sheet supports Equal and Exact. Equal divides among all selected people plus the current user. Exact accepts each other person's share and shows the current user's remainder. Show total, others' total and the user's share.
- Use decimal/minor-unit arithmetic and deterministic rounding. Allocate any remainder explicitly so shares sum to the total. Reject negative, non-finite and over-total amounts. Do not let Done confirm an over-budget split. Reset sheet draft on open and preserve confirmed values when reopening.
- Validate nonblank title, positive amount, valid account and split before saving. Prevent duplicate taps. Show progress and retain the draft on failure.
- Save the main transaction with signed amount, type, category, account and participant snapshots. Apply the account balance change exactly once. For each selected friend, create the linked shared record and update the appropriate friendship balance. For each contact, create a linked 'gave' record and adjust that contact's balance.
- For an expense paid by the user, the account currently decreases by the full expense; other people's shares become receivables. The user share is the expense less those shares. Preserve this cash-flow interpretation and explicitly define reporting treatment of reimbursements.
- Return to the previous screen after the complete operation succeeds. If a multi-record operation partially fails, surface its state and provide a safe recovery path rather than blindly repeating the entire save. See section 7.

### Transaction detail and editing

Reference — `app/transaction/[id].tsx`.

- Show title, amount, type, category, date/time, note, account and participants. Resolve by ID even if the record is outside the current history page.
- Edit title, amount, category and note. Retain expense/income sign. Save or cancel, validate fields and show progress.
- On amount or account changes, calculate the correct balance delta using the original record. If changing accounts is supported, reverse the old account and apply the new one. Reconcile linked shares or explicitly disallow unsupported edits with an explanation.
- Delete requires confirmation. Reverse the account effect and remove or reconcile linked contact/shared records according to their state. Do not silently lose the ability to reverse a balance because the record was not loaded.
- Show not-found, loading and error states separately. A missing page is not proof that a transaction was deleted.

### Accounts

Reference — `app/settings/accounts/index.tsx`, `app/settings/accounts/[id].tsx`, `store/account-store.ts`.

- List accounts with name, type, color/icon, balance and default marker. Tap opens edit. Add opens the same form in new mode.
- Types are Cash, UPI, Bank and Custom/Other. Form accepts name, opening balance, type, icon and color. Validate name and numeric balance. The first account becomes default.
- Set Default clears the previous default and marks the chosen account. Distinguish the account's default flag from the local preferred account setting and reconcile stale selections.
- Deletion requires confirmation. Decide explicitly how to handle accounts referenced by historical transactions and the last account; prefer preserving history and explaining any restriction. Refresh defaults after deletion.
- Account balance changes are reflected in Home and transaction entry. Do not calculate a new balance from only a partial page of history.

### Statistics and category detail

Reference — `app/(tabs)/stats.tsx`, `app/category/[key].tsx`, chart components.

- Current/History tabs share the selected time range. Support 1 week, 1 month, 3 months, 6 months, 1 year, All Time and a custom date range.
- Current view shows income, expenses, net and transaction count. Toggle outgoing/incoming to update category breakdown. Donut chart shows category amounts and percentages, with a readable legend and empty state.
- Tap a category to open Category Detail with the selected flow. Show category total, count and date-grouped transactions. Switching flow updates the data; tapping a row opens its transaction detail.
- History groups by month and shows income, expense and net trends. Use a lightweight bar chart and accessible values. Use consistent time-zone boundaries and avoid mixing rolling windows with calendar months.
- Custom range opens a date selection sheet. Confirm valid start/end dates and allow cancel. Make the selected range visible.
- Compute totals from the full requested range through aggregation or complete paginated reads. A recent-page limit must never silently truncate statistics. Handle zero totals and unknown/custom category IDs.

### People and contacts

Reference — `app/(tabs)/friends.tsx`, `app/person/[id].tsx`, `store/friends-store.ts`, `store/contacts-store.ts`.

- People has All, Friends, Contacts and Requests views. Search local names and discover app users by username. Remote search begins after at least two characters; debounce and ignore stale responses. Exclude self and identify existing friends or pending requests.
- Send request, accept incoming request, reject incoming request and show outgoing pending requests. Reflect status changes without duplicate requests. Confirm friend removal and contact deletion.
- Add Contact collects name and optional phone/email. Assign a stable avatar color. Editing and deletion should preserve or explicitly resolve linked history. Contacts are local-person records in Firestore, distinct from registered friends.
- Show person name/avatar, type and balance with explicit 'They owe you', 'You owe' or 'Settled' labels. Positive balance means they owe the current user; negative means the current user owes them.
- Long press enters selection mode. Support select/deselect, cancel and confirmed applicable bulk actions. Keep friend and contact IDs typed separately.
- Person Detail shows balance and active/history entries. Friends use shared transactions; contacts use contact transactions. Add a contact transaction with gave/received direction, amount, description and optional note. Edit where supported.
- Support mark selected entries settled, restore from history and delete selected eligible entries. Recalculate balances once per actual state transition. Show who can edit/delete a shared entry and explain unavailable actions.
- Offer Settle Up for applicable balances. Empty lists, missing people, pending operations and errors have clear states.

### Shared expenses and settlements

Reference — `store/shared-transaction-store.ts`, `app/settle/index.tsx`, `app/settle/[friendId].tsx`.

- A shared expense creates one participant-specific shared record per friend, linked to the creator's main transaction. Show the participant's share in their view. Preserve creator/participant names and IDs for historical display.
- Shared records start pending and can be approved. Existing code checks expiration after snapshots and marks expired pending records approved after 15 days. Define a reliable expiry mechanism that does not depend solely on a screen being open. Any backend scheduling change is a separate decision.
- Creator edits to title, note or participant amount update linked state and adjust unsettled balances by the difference. Deleting a shared record or multiple eligible records reverses the unsettled effect once. Settled records require explicit handling.
- Settlement screen accepts a friend or lets the user select one. If the friend owes the user, request the outstanding amount. If the user owes the friend, prefill the amount and allow a positive payment amount, account and optional note.
- Recording a payment creates a settlement, adjusts the friendship balance toward zero and subtracts from the payer's selected account. Handle partial payment and prevent accidental overpayment unless an explicit product decision allows it.
- Settlement list has Pending and History. Show payer, receiver, amount, date and status. Confirm or reject eligible incoming payments with confirmation and clear result feedback. Requests are distinct from completed payments.
- The reference implementation contains local notification messages and some status handling that is incomplete or ambiguous. Do not claim a remote notification was sent unless delivery is implemented. Define the exact balance changes for request, payment, approval, rejection and expiry before coding.

## 6. Data contract and compatibility

### Existing Firestore collections

The Kotlin data layer must use the same collection names and document IDs. Treat the TypeScript interfaces and actual serialized writes as the initial reference. Verify representative legacy documents in a test environment before finalizing mappers. Fields below are the fields used by the current client, including optional and legacy fallbacks.

| Collection | Fields and mapping |
| --- | --- |
| `users/{uid}` | `uid`, `username`, `displayName`, `email`, optional `avatarUrl`, `avatarColor`, `createdAt`, `stats.totalOwedToMe`, `stats.totalIOwe` |
| `usernames/{lowercaseName}` | `uid`; lookup used during username availability and profile changes |
| `accounts` | `userId`, `name`, `type` (upi/cash/bank/custom), `balance`, `icon`, `color`, `isDefault`, `createdAt`, sometimes `updatedAt` |
| `transactions` | `title`, signed `amount`, `category`, `date`, `createdBy`, `createdByName`, `version`, `participants`, `note`, `type`, `accountId`, `users`, `createdAt`, `updatedAt` |
| `friendships` | `users` array, `balances` map keyed by UID, `createdAt`; document ID identifies the friendship |
| `friendRequests` | `fromUid`, `fromUsername`, `fromDisplayName`, `toUid`, `toUsername`, `status`, `createdAt` |
| `contacts` | `userId`, `name`, optional `phone`, `email`, `avatarColor`, `balance`, `createdAt`, `updatedAt` |
| `contactTransactions` | `userId`, `contactId`, `type` (gave/received), positive `amount`, `description`, `note`, `date`, `settled`, optional `linkedTransactionId` |
| `sharedTransactions` | `title`, `category`, optional `note`, `creatorUid`, `creatorName`, `participantUid`, `participantName`, `participantAmount`, optional `amount`, `creatorAmount`, `linkedTransactionId`, `users`, `status`, `autoApproved`, `settled`, `createdAt`, `expiresAt` |
| `settlements` | `payerId`, `payerName`, `receiverId`, `receiverName`, `amount`, `status`, optional `note`, `accountId`, `users`, `timestamp`, `expiresAt`, `autoApproved` |

Transaction participants contain `uid`, `displayName`, `username`, `amount`, `status` (active/rejected) and optional `avatarColor`. The main transaction's `users` array is written from creator and participant IDs. The current create form includes contact IDs in the participant list, so distinguish contact IDs from real user IDs in the domain model and assess compatibility before changing how this array is written.

The current shared record may contain full amount and creator share for creator use. Display only the appropriate participant share in participant-facing UI. Existing transaction types and status strings must remain readable. Preserve unknown fields on partial updates.

### Mapping rules

- Existing dates are generally ISO strings. Readers should accept ISO strings and any legacy Firestore timestamp values found in actual samples. Write the existing format for compatibility until a coordinated format change is approved.
- Convert document IDs from snapshot metadata. Use explicit nullable fields and safe defaults for older records. Existing transaction fallbacks include type inferred from sign, empty participants and account ID `default`; contacts infer type from the old signed amount where needed.
- Preserve unknown category IDs with a fallback icon and label. Built-in categories are food, transport, shopping, education, groceries, entertainment, utilities, health, subscriptions, travel, rent and other.
- Legacy icon names and emoji need a mapping to a compact Android vector registry. Account types use cash, QR/UPI, bank and wallet symbols. Unknown icons fall back to a generic symbol.
- Use integer minor units or decimal arithmetic in the domain. Existing amounts are Firestore numbers, so define and test conversion at the boundary, including negative amounts and rounding. Do not change stored numeric units without a coordinated migration.
- Currency settings currently format INR, USD, EUR and GBP. This is display formatting, not currency conversion. Confirm the single-currency assumption before allowing mixed-currency accounts.
- Read old documents without rewriting them on launch. Any repair or schema evolution needs a separate versioned plan and a reversible rollout.

### Queries and data access

- Home needs accounts and a small page of transactions sorted by the transaction date. Existing queries sort by creation time, which can differ. Confirm indexes and missing-field behavior for the selected ordering.
- Activity needs creator and participant transactions plus settlements, deduplicated by document ID. Use stable ordering with document ID as a tie-breaker and cursor pagination. Retain independent cursors for distinct queries.
- Contact history and shared history load when needed, with page sizes and per-person filters. Fetch a detail by ID when it is outside the loaded page. Friend requests and friendship summaries can be observed when People or relevant indicators need them.
- Existing limits are 500 per transaction query, 200 settlements and 300 shared transactions. Contacts currently have an unbounded transaction listener. Replace these with bounded loading and explicit history pagination.
- Statistics need complete data for the requested range. Use a measured aggregation strategy or paginated range reads. Avoid one listener per chart or per row.
- Share subscriptions across screens, stop unused listeners, and avoid re-fetching unchanged friend profiles. Handle cached results, pending writes, reconnects and errors without clearing visible content unnecessarily.
- Do not depend on an incomplete local page to reverse balances or find linked records. Query linked records explicitly when required.

## 7. Financial behavior and operation contracts

### Sign conventions

| Record | Meaning |
| --- | --- |
| Personal income | Positive transaction amount; increases selected account balance |
| Personal expense | Negative transaction amount; decreases selected account balance |
| Friend/contact positive balance | Other person owes the current user |
| Friend/contact negative balance | Current user owes the other person |
| Contact `gave` | Positive amount owed by contact, unless already settled |
| Contact `received` | Negative balance effect, unless already settled |
| Settlement payment | Reduces the payer's obligation toward zero; payer's selected account decreases |

### Mutation rules

1. Define a single domain operation for each user action. Validate inputs and capture the relevant original values before writing.
2. Where documents must change together, use supported atomic Firestore operations. Use current stored values for balance deltas when concurrent changes are possible. Establish how each operation behaves offline before enabling it.
3. Creating a personal transaction changes the account once. Editing changes the difference between old and new signed amounts. Deleting reverses the original effect once.
4. Splitting a paid expense creates one linked record per selected friend/contact and updates only their respective outstanding balances. The account reflects the full amount paid. Store the calculated shares with the operation.
5. Changing a split adjusts each affected outstanding balance by the difference. Removing a linked unsettled record reverses its effect. Settled records require an explicit product rule before modification.
6. Contact entry creation, edits, deletion, mark-settled and restore update the contact balance exactly once. For bulk actions group deltas by contact and skip entries already in the requested state.
7. A settlement request creates a request without moving money. A recorded payment, approval, rejection and expiry must each have a defined transition table. Never apply the same balance effect both at creation and approval.
8. Disable repeated submission while an operation is active. Use stable operation IDs or equivalent deduplication for retries. On ambiguous completion, check the recorded operation before retrying. Show actionable errors and preserve drafts.
9. Account deletion and changes to linked history need explicit rules. Do not infer missing original values from an incomplete UI list.

The reference uses several sequential writes for transaction creation, balance changes and splits. It also contains incomplete or inconsistent settlement handling. These are parity risks. The migration must document intended behavior and test it against existing data before enabling new writes. Changes affecting existing clients require compatibility verification.

### Example acceptance calculations

- Starting account 1,000; expense 120 → account 880. Edit expense to 150 → 850. Delete → 1,000.
- Expense 120 split equally among three people including the payer → two receivables of 40, payer share 40, account decreases by 120.
- Contact balance +100; receive a settlement of 30 → +70. A repeated confirmation must leave +70.
- Contact balance -80; pay 50 → -30 and the payer account decreases by 50.
- Equal split of 100.00 among three → shares sum to exactly 100.00 using a documented deterministic rounding rule.

## 8. Settings and local data

### Profile and settings

Reference — `app/(tabs)/profile.tsx`, `app/settings.tsx`, `app/settings/profile.tsx`.

- Profile tab displays avatar, display name, username and counts for friends, contacts and transactions. Counts must reflect the intended full scope, not the number of loaded pages.
- Link to Edit Profile, Manage Accounts, Defaults, Custom Categories, Quick Transactions and Notifications. Include currency and haptic preferences from the separate settings route in the consolidated destination.
- Edit display name, username and photo. Username input is normalized and availability checked after a short delay, with a final check on save. Preserve the original value until save succeeds.
- Pick an image using Android's photo picker, preview it, resize/crop as needed and upload to the existing profile image location. Save the download URL with the profile. Handle cancellation and upload failure.
- Change password with current password, new password and confirmation. Validate required fields and matching values; show success/failure and clear the fields after success.
- Sign out requires confirmation and returns to Welcome after session cleanup.

### Defaults and preferences

- Choose a preferred payment account and default category. Fall back gracefully if a selected item has been removed.
- Currency picker offers INR, USD, EUR and GBP. Update formatting throughout the app without changing stored amounts.
- Haptic toggle controls optional interaction feedback. Notification toggle controls the documented local notification behavior. Existing per-type switches are placeholders, so either implement independent preferences deliberately or show them as informational until supported.
- Persist preferences using DataStore. Decide which preferences are device-wide and which belong to a user. Keep per-user templates, categories and inbox separated between accounts.

### Custom categories

- List custom categories with name, icon and color. Add and edit through a sheet with a name field and curated icon/color selectors. Validate nonblank name and prevent accidental duplicate submissions.
- Delete with confirmation. Existing transactions must retain a readable category label or fallback. Define how deleted categories are represented before removing a category used in history.
- Current custom categories are stored locally under `budgett-categories`. Preserve their IDs when importing so existing transactions still resolve.

### Quick transactions

- List templates with title, amount, category and usage count. Add/edit a template with title, amount, type, category, optional account and note. Delete with confirmation.
- Home opens a template picker. Tapping a template creates the transaction using the configured account or a valid fallback. Increment usage and last-used time only after success.
- Keep template IDs and dates when importing. Current storage key is `budgett-quick-transactions`.

### Notifications

- Local inbox has Transactions and Settlements tabs, unread badges, search, mark all read and delete. Friend requests appear with transaction notifications in the current UI.
- Tapping marks read and routes to the relevant person, requests or settlement flow when a valid target exists. Handle missing targets gracefully.
- Preserve pending/approved/expired status, hidden/archive state and timestamps. Existing notification expiry is 15 days. Define whether expired items are archived and how counts change.
- Current notifications are stored under `notification-storage` on the device. Shared records can be observed by the other user through Firestore, but local notification creation alone does not deliver a message to another device. Push delivery would require separate work.

### Local migration

Existing AsyncStorage keys include `budgett-settings`, `budgett-categories`, `budgett-quick-transactions` and `notification-storage`. The Kotlin app cannot directly assume DataStore can read these values. If shipping as an update to the same Android app, inspect the installed storage format in a test installation and implement a one-time, versioned import with validation. Preserve source data until import succeeds, make the import repeatable, and test interrupted upgrades. If the package changes or local data is inaccessible, provide a documented export/import option or explicitly disclose the loss of local preferences. Firebase cloud records remain separate from local preferences.

## 9. Performance and application size

### Goals and measurement

The reported Expo build is approximately 90–100 MB. No release APK/AAB was available for inspection, so its exact contents and device download size are unknown. Measure the Kotlin release before making any size claim. Native Compose and Firebase still contribute to the binary.

Proposed acceptance targets for discussion at implementation approval

| Metric | Initial target | Measurement |
| --- | --- | --- |
| Play download size | Aim below 25 MB on a representative ARM64 device | Play Console device-specific download estimate |
| Universal APK | Track separately, no assumed equivalence to download size | Release artifact and APK Analyzer |
| Cold start to first meaningful UI | Median under 1.5 s on a chosen mid-range device | Release build, repeated cold starts |
| Cold start to usable cached dashboard | Median under 2 s when a session and cache exist | Time from launch to interactive Home |
| Fresh online login / first load | Show progress immediately; report network-dependent time separately | Timed test with fixed network conditions |
| Scrolling | Aim for smooth 60 Hz on the reference device | Frame timing during long activity and people lists |

These are proposed goals, not guarantees. Select and record the exact device, Android version, network, dataset and build variant. Collect at least 20 cold-start samples and report median and p90. Measure fresh install, cached launch, signed out, offline and large-history scenarios separately. Compare APK, AAB and Play-delivered size using the same definitions.

### Implementation expectations

- Do not start every listener during launch. Restore the session, render the shell and cached data, then load the minimal Home data. Subscribe to feature data while needed.
- Keep a bounded recent page and cursor-based history. Start with 20–50 items per page and tune based on profiling. Load older pages near the end of a list.
- Use Compose lazy lists for potentially long content. Provide stable keys and avoid sorting or formatting entire datasets during recomposition.
- Share repository streams and avoid one profile fetch per row. Cache friend display data within the session.
- Compute summaries off the UI thread where appropriate. Cache derived state by inputs and reuse date/currency formatters.
- Use system fonts by default and a small vector icon set. Review the release artifact for unused resources and dependencies.
- Enable release minification and resource shrinking and verify the optimized release behaves correctly. Produce an AAB for Play and a direct-install APK for testing.
- Profile with Android Studio tools and repeatable startup benchmarks. Measure before adding caching layers or further dependencies.
- A network outage must not keep the splash visible indefinitely. Show cached content or a retry state while preserving the ability to navigate.

## 10. State, error and interaction details

### Common screen states

| State | Expected behavior |
| --- | --- |
| Initial load | Keep navigation available once the session is known; show placeholders only where content is missing |
| Empty | Explain the empty state and offer a relevant action such as Add Account or Add Transaction |
| Loaded | Render content with stable IDs and correct totals |
| Refreshing | Retain existing content and indicate refresh without blocking the screen |
| Offline with cache | Show cached content and a clear offline indicator; mark pending writes where applicable |
| Offline without cache | Show a retry action and an explanation that data is unavailable |
| Mutation in progress | Disable the relevant submit action, show progress and prevent double taps |
| Mutation failed | Preserve the draft, explain failure and offer a safe retry |
| Missing record | Explain it may have been removed and offer navigation back |
| Session changed | Cancel old work, clear prior user state and route to the appropriate session screen |

### Input behavior

- Amount fields accept valid decimal input for the selected locale, show the currency symbol and reject non-finite or negative input where a positive amount is required. Opening balances may be signed if supported by the product.
- Keep raw input while editing so a trailing decimal separator does not jump. Parse on validation and format only when appropriate.
- Text fields have visible labels, keyboard actions and errors. Scroll focused fields above the keyboard. Support paste, large text and accessibility navigation.
- Confirmation dialogs identify the affected item and consequences. Destructive actions have an explicit cancel path.
- Search is debounced where it triggers remote reads. Cancel or ignore superseded searches. Distinguish no results from a failed request.
- Bottom sheets close on back and dismiss gestures. Preserve committed values when canceled. If a draft is materially changed, confirm before discarding.
- Use localized date and number formatting. Store instants consistently and calculate day/month boundaries in the user's local time zone.

### Proposed decisions for ambiguous reference behavior

The following are proposed defaults for the Kotlin implementation. Review them before implementing the affected writes.

1. **Profile readiness** — distinguish a missing profile from a failed read. Do not send an existing user to setup on a transient error.
2. **Account defaults** — prefer an explicitly selected valid local default, then the account marked default, then the first available account. If no account exists, require creation.
3. **History and totals** — list pagination is independent of totals. Show totals only for a complete requested range or label partial data clearly.
4. **Currency** — one display currency per installation/user preference, initially INR as in the reference. Changing it does not exchange money.
5. **Split rounding** — allocate minor-unit remainders in a stable participant order; show the exact shares before saving. Reject shares exceeding the total.
6. **Shared approval** — pending/approved status should describe review, while settled describes outstanding balance. Define the transition table with the current clients before enabling writes. Approval must not duplicate a balance already recorded at creation.
7. **Settlement requests** — a request does not change balances. A payment records an amount and payer account. Confirm/reject behavior must be reconciled with the reference before rollout; never apply a payment twice.
8. **Expiry** — reference code checks shared transaction expiry after snapshots. Define whether the 15-day rule is still required and which actor applies it. Client-only execution cannot guarantee timely expiry when no app is running.
9. **Deletion** — prefer preserving referenced accounts/categories in history, using archival where needed. If archival requires new fields, coordinate compatibility first. Avoid silently removing outstanding shared balances.
10. **Notifications** — keep the current inbox local for the first release. Generate inbox entries from observed state transitions where needed, deduplicate them and respect preferences. Remote push is a separate feature.
11. **Profile navigation** — consolidate the duplicate Profile and Settings surfaces into one destination with all existing controls.
12. **Exports** — existing CSV columns are Date, Title, Category, Type, Amount. Preserve these columns for compatibility, correctly quote fields, and distinguish settlement rows explicitly. Review any additional columns before release.

## 11. Screen and interaction acceptance checklist

| Screen | Acceptance scenarios |
| --- | --- |
| Welcome | Sign In and Create Account open the correct forms; back returns predictably |
| Login | Empty/invalid fields, correct credentials, failure, reset email, repeated submit, restored session |
| Signup | Password confirmation, validation, successful registration, profile setup and interruption during setup |
| Profile setup | Username availability, display name, duplicate check, retry and successful Home navigation |
| Home | No accounts, one/multiple accounts, correct monthly sums, cached launch, refresh, recent ordering, quick entry |
| Activity | Month selection, every type/time/category filter, amount bounds, combined search, reset, pagination, empty results, CSV share/cancel |
| New transaction | Income and expense, default selection, invalid amount/title, account change, equal/exact split, cancel, save and retry |
| Transaction detail | Direct ID lookup, edit amount/category/note, cancel edit, delete confirmation, linked records and account balance |
| Accounts | Add each type, edit, default selection, delete referenced account handling, no accounts and stale default |
| Stats | Each range, custom dates, outgoing/incoming, zero values, legend selection, category navigation, history totals |
| Category detail | Built-in/custom/unknown category, flow switch, total and count, opening a transaction |
| People | Local search, remote search, request send/accept/reject, pending states, add contact, selection and deletion |
| Person detail | Friend/contact distinction, positive/negative/zero balance, add/edit entry, multi-select, settle/restore/delete |
| Settlements | Request versus payment, partial payment, account selection, pending/history, confirm/reject and repeated actions |
| Notifications | Unread badge, search, mark read/all read, delete, archive and navigation to valid/missing targets |
| Profile/settings | Edit profile/photo/password, cancel photo picker, currency/haptic preferences, defaults and sign-out |
| Categories | Add/edit/delete, icon/color selection, history fallback after deletion |
| Quick templates | Add/edit/delete, account fallback, one-tap save, usage count and failed save |
| Notification settings | Master toggle persists and has documented effect; unsupported controls cannot imply functionality |

## 12. Testing strategy

### JVM tests

- Money parsing, formatting, sign conventions, precision, rounding and equal/exact split totals.
- Account deltas for create, edit, delete and account transfer; linked contact and friend balance transitions.
- Settlement state transitions, duplicate actions, partial amounts, expiry rules and invalid transitions.
- Date ranges at month/year boundaries, local time changes, grouping and chart aggregates.
- Legacy document mapping, missing fields, unknown categories and ISO/timestamp date conversion.
- Query merging, duplicate IDs, pagination boundaries and complete-range statistics.
- CSV escaping, preference serialization and repeatable local import.

### Repository and integration tests

- Use a dedicated Firebase test environment or emulators with representative fixtures. Exercise session restoration, profile setup, account changes, transaction creation and linked writes.
- Verify existing documents read correctly and Kotlin writes remain readable by the current client. Compare field names, numeric units, date formats and status values.
- Simulate network loss, pending writes, reconnection, interrupted operations and concurrent updates. Confirm balances and linked records remain consistent.
- Verify listeners stop when their scope ends and do not duplicate after navigation or sign-out.
- Test local data import using a test installation of the existing app, including interruption and re-run.

### Compose and device tests

- Test each screen and navigation path in the acceptance checklist, including back behavior and process recreation.
- Test small and large phones, large font scale, screen reader labels, dark/light themes, keyboard overlap, orientation and tablet layout.
- Test low-memory behavior with long histories and many contacts. Verify smooth scrolling and no unexpected repeated animations.
- Run release startup benchmarks and inspect artifact size. Record results with device and build details.

### Financial regression fixtures

Maintain a small set of known starting balances and expected results. Cover a personal expense, income, edited amount, deleted transaction, split expense with a friend and contact, partial settlement, rejected request and restored contact entry. Verify every affected balance and record after each action, including a repeated tap or retry.

## 13. Release and coexistence

- Decide whether the Android app replaces the existing Play listing. For an in-place update, preserve the application ID and existing distribution identity and increment the version code. Verify upgrade behavior on a test device.
- Register the Android app with the existing Firebase project as needed and use its platform configuration. Verify the same users and documents are available in a test environment.
- Compare old and new clients against the same test data. Do not switch production document formats while older clients are still in use without a compatibility plan.
- Test login persistence and local preference import during an actual upgrade. If local data cannot be imported, document the impact and provide an export/import path before release.
- Produce signed release artifacts through the chosen Android release process. Inspect the AAB and device-specific download estimate. Use an APK for direct QA installation.
- Prepare a staged rollout and monitor startup, crashes, failed operations and data consistency. Keep a rollback plan for the app release and any separately approved data changes.
- The original React Native directory remains available until the user explicitly decides to retire it.

## 14. Definition of done

The migration is complete when all of the following are demonstrated.

- Every in-scope route and interaction in this specification is available in the Android app.
- The Minimal premium finance design system is applied consistently, with accessibility and system navigation verified.
- Existing test accounts and representative legacy documents render correctly. New writes remain compatible with the agreed data contract.
- Personal, shared and contact balance calculations pass regression tests, including retries and linked changes.
- Offline and error states work without indefinite loading or silent data loss.
- Local preferences and templates are preserved on upgrade, or the approved alternative is documented.
- Release size and cold-start measurements are recorded against the targets in section 9.
- The release build passes automated and manual checks and the user has approved the rollout.

## 15. Decisions to confirm before implementation

The following items need product or release confirmation. They do not prevent reviewing this specification.

- Whether the Android app must replace the existing Play listing and retain local app data.
- Minimum supported Android version and the representative performance test device.
- Whether light theme ships with the initial dark-first design.
- Exact handling of settled shared records, account deletion, split edits, payment rejection and expiry.
- Whether profile counts and statistics require full historical totals immediately or may load after the screen opens.
- Whether notification delivery stays local and whether the existing per-type switches should become functional.
- Whether the proposed size and startup goals are appropriate after a baseline release measurement.

## Appendix — reference files

Use the current files in the parent directory as the source of behavior. In particular, inspect the actual write code in `store/transaction-store.ts`, `store/contacts-store.ts`, `store/shared-transaction-store.ts`, `store/friends-store.ts` and `app/transaction/create.tsx` before implementing financial operations. The source contains sequential writes and status edge cases that must be resolved with test fixtures.

Official references for platform capabilities

- [Jetpack Compose](https://developer.android.com/develop/ui/)
- [Material 3 in Compose](https://developer.android.com/develop/ui/compose/designsystems/material3)
- [Firestore offline persistence](https://firebase.google.com/docs/firestore/manage-data/enable-offline)
- [Expo app size reference](https://docs.expo.dev/distribution/app-size/)

This specification describes intended behavior. Any deviations discovered during implementation should be recorded with their rationale and brought back for approval when they change product behavior or existing data.

## Appendix A — navigation contract

The names below are proposed destinations. They may be implemented as typed routes or sheets. IDs are arguments rather than serialized full objects. A screen resolves its current data through the appropriate repository.

| Destination | Entry and exit |
| --- | --- |
| Welcome | Signed-out launch or sign-out; Sign In and Create Account |
| Sign In | Welcome; success resolves profile; back returns to Welcome |
| Create Account | Welcome or Sign In; success opens Profile Setup |
| Profile Setup | New session without profile; completion opens Home |
| Home | Main tab; account cards, Quick, Settle, Stats, recent rows, See All and inbox |
| People | Main tab; search, request actions, add contact, person details |
| Activity | Main tab; month and filter controls, export, transaction/settlement detail |
| Stats | Main tab; range, flow, chart legend, history and category details |
| Profile | Main tab; edit profile, accounts, defaults, categories, quick templates, notification preferences, currency, haptics, sign-out |
| New Transaction | Global Add; save returns to caller, cancel discards after confirmation if changed |
| Transaction Detail | Open by transaction ID from Home, Activity or category detail; edit inline or in a sheet, delete returns to caller |
| Category Detail | Category ID plus incoming/outgoing flow; switch flow or open transaction |
| Person Detail | Person ID plus friend/contact type; active/history, add/edit, selection and settlement |
| Settlements | Home shortcut or person action; pending/history and New Settlement |
| Settle Up | Friend ID or new mode; select friend and account, request or record payment |
| Notifications | Home bell; tab/search/read/delete and navigation to relevant record |
| Accounts | Profile or Home Add Wallet; list, add, edit, default and delete |
| Account Form | Account ID or new mode; save returns to Accounts |
| Defaults | Profile; select preferred account and built-in category |
| Custom Categories | Profile; list, add/edit sheet, delete confirmation |
| Quick Templates | Profile; list, add/edit sheet, delete confirmation |
| Notification Preferences | Profile; master preference and supported type controls |
| Edit Profile | Profile; image picker, name/username, password form |

## Appendix B — interaction details and edge cases

### Transaction entry

The current form defaults to Expense and uses a text amount field. The proposed premium design can use a large amount field with the system numeric keyboard. A custom keypad is optional and must retain accessibility and paste support if chosen.

- Switching to Income hides split controls. Clear or explicitly preserve the draft split for switching back, but never submit expense participants with an income.
- The account sheet lists the balance beside each account and marks the selection. Selecting an account closes the sheet. Empty list offers Add Account.
- The category selector supports built-ins and custom IDs. Show the selected category name even when the set is large.
- The people picker has separate Friends and Contacts sections, a search field, selected count and Clear action. A person can be selected once. Removing a person removes their draft share.
- The split summary shows the total paid, the payer's share, each other share and Adjust. Equal mode recalculates when the total or participants change. Exact mode marks an invalid split and asks for adjustment when the total changes.
- On save, validate against the current session and current account. Show one result for the whole operation. A failed linked write must remain visible as a recoverable operation.

### Activity and detail

- The current activity view combines transaction and settlement records. Give settlements a distinct type badge and avoid classifying every settlement as income in exports.
- Keep selected month and filters when returning from detail. Reset filters to the default month and clear search only when the user chooses the corresponding reset action.
- Month labels and daily grouping follow local calendar boundaries. Handle daylight-saving changes using calendar dates.
- Detail should show the original amount and account even if a category or participant has since been removed. Show fallback labels for missing references.
- Existing transaction edit UI exposes title, amount, category and note. Account transfer and split editing need explicit rules because changing only the main record can leave linked balances inconsistent.

### People and settlement

- A contact is a person recorded by the current user; a friend is a registered user with a shared friendship. Their actions and storage differ even if rows look alike.
- Search results distinguish an existing friend, an outgoing request and an incoming request. The reference searches by username prefix after two characters. Limit results and show a loading indicator.
- Friend request acceptance creates a friendship with zero starting balances. Rejection removes or marks the request according to the agreed compatible behavior. Friend removal must explain what happens to outstanding balances.
- Person detail supports selection of active and history entries separately. The current view initially shows 30 entries and can reveal more; the Android version should page them. Selection count and available actions update immediately.
- Contact entries use Gave/Received with a positive entered amount. Editing a settled entry must not change the outstanding balance. Restoring it reapplies its signed effect.
- Shared records distinguish creator and participant. The creator can edit or delete eligible records; other participants can review their own share. Show pending and approved states independently from settled/history state.
- Settle Up preselects the friend when opened from a person. If the current user owes money, prefill the outstanding amount and offer account selection. If the other person owes money, show a request action without debiting an account.
- The current settlement statuses include pending, completed, rejected and requested. Document how each maps to visible tabs and to balance changes. Some current UI paths use inconsistent identity/status assumptions; resolve them with test fixtures before releasing.
- Do not conflate recording a payment with initiating a bank transfer. Budgett tracks payments entered by the user.

### Preferences and feedback

- Profile photo selection can be canceled without changing the stored photo. Preview a new photo locally, then upload on save. Keep the previous image if the upload fails.
- The reference username availability check waits approximately 500 ms after changes. Ignore results for superseded input.
- Password change uses the current password and matching new values. Keep password fields separate from the ordinary profile save action.
- Use snackbars for brief confirmations and errors, inline messages for field errors, and dialogs for consequential actions. Do not display raw internal errors to users.
- Custom category and quick-template editing use cancel/save actions. Delete requires confirmation. Unknown legacy icon names use a consistent fallback.
- Notification rows show time, title, message, unread indicator and status when relevant. Marking all read updates the badge. Avoid generating duplicate inbox entries after app restart.

### Direct person entries

The person screen can create an entry directly, independently of New Transaction. This distinction must survive migration.

- Open Add from Person Detail. Choose Gave or Received, enter a positive amount, a description and optional note. The reference accepts arithmetic expressions in the amount field. If retained, support only a defined numeric expression grammar with parentheses and basic arithmetic, clear validation, and division-by-zero handling.
- For a contact, create a contact transaction and adjust the contact balance. For a friend, create a shared record without requiring a linked personal transaction and adjust the friendship balance. Confirm the intended effect on personal accounts for direct entries before implementation.
- Edit an eligible entry from its detail sheet. Preserve the note and direction. A change from Gave to Received must reverse the old effect and apply the new one.
- Tap an entry for details. Long press selects entries. Active entries can move to history; history entries can be restored. Confirm deletion and restrict shared deletion to the creator's eligible entries.
- Settle All asks for confirmation and moves applicable active entries into history. Compute the actual net effect of the selected entries; do not assume that marking history creates a bank payment.
- The reference represents some friend amounts with a sign while split-created participant amounts are positive shares. Define a perspective-aware conversion for creator and participant views and test both users before enabling edits or settlement.

### Additional compatibility cases

- The reference may store a shared record with no `linkedTransactionId`, or a category such as `general` that is not in the built-in list. Render these records with a fallback and retain the original value.
- A transaction can be created today with a date different from its creation time in legacy data. Test ordering and pagination using both fields.
- A selected default account may differ from the account marked default, or may have been deleted. Apply the documented fallback consistently across Home, templates, transaction entry and settlement.
- A user may have no profile after registration, no accounts after profile setup, or no network on a later launch. Each state must have a distinct path.
- A shared record can arrive while its related personal record is not in the current page. Resolve the linked record when needed and handle missing links without changing unrelated balances.
- A signed-out device may still contain local settings and notification history from a prior session. Confirm account separation and upgrade behavior with two test users.
- The current app has a separate Settings route that exposes currency and haptic settings. Ensure the consolidated Profile destination retains those controls even though the tab's existing menu is shorter.

## Appendix C — proposed screen layouts

These sketches establish hierarchy. Final spacing follows the tokens in section 4.

### Home

```text
Budgett                         Inbox
Overview
------------------------------------
Total balance
₹84,650.00
------------------------------------
Income              Spending
₹42,000             ₹18,500
Accounts                       All >
[ Bank · ₹64,650 ] [ Cash · ₹20,000 ]
Quick             Settle      Stats
Recent activity                All >
Today
  Groceries                       -₹850
  Salary                        +₹42,000
------------------------------------
 Home   People   Activity   Stats   Profile
                         Add transaction
```

Use the accent on the primary Add action and selected navigation item. The example values are illustrative. On narrow screens, keep the navigation bar and Add action legible without overlapping labels.

### New transaction

```text
Close           New transaction
Expense | Income
                 ₹ 0
Title            [                  ]
Category         [ Choose          >]
Account          [ Choose          >]
Note             [ Optional         ]
Split with       [ Add people      >]
                 [ Save expense     ]
```

Keep the primary action visible above the keyboard where practical. Selecting people expands a compact share summary with an Adjust action. Use a sheet for account and category selection.

### Statistics

```text
Statistics
Current | History          Range >
Income             Spending
Net balance        Transactions
Outgoing | Incoming
       [ Donut chart ]
Category                Amount  %
------------------------------------
```

The chart and legend share selection state. Include an accessible textual summary and a clear no-data state.

### Person detail

```text
Back              Person name
Avatar       Name / friend or contact
Balance             They owe you
₹1,250
[ Add entry ]          [ Settle up ]
Active | History
Date / entry rows
```

Use the same layout for contacts and friends while exposing actions appropriate to each type. Long press selects eligible entries and replaces the header with the selection count and actions.

### Profile and settings

```text
Profile
Avatar   Display name
         @username
Account
  Edit profile                  >
  Manage accounts               >
Preferences
  Defaults / Currency           >
  Custom categories             >
  Quick transactions            >
  Notifications / Haptics       >
  Sign out
```

Group rows with fine separators and consistent icon sizes. Show the current value for settings that have one. Sign-out remains visually separate from routine preferences.
