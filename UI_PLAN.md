# Budgett redesign execution plan

[DESIGN_SPEC.md](DESIGN_SPEC.md) defines how Budgett should look, read, and behave. This plan maps that design to the existing Expo app, sets the implementation order, and defines what to verify. Start with the Android experience for tracking multiple bank accounts, UPI and debit methods, credit cards, recurring payments, and investments. The first reviewable milestone is a complete everyday expense flow.

## Baseline and scope

The repo uses Expo SDK 54, Expo Router 6, React Native 0.81, Zustand, Firebase, and Reanimated. The current app is dark and ships as `com.budgett.app` on Android. Keep the Expo app as the implementation target. [budgett_kotlin](budgett_kotlin) is a separate Android implementation with overlapping data. Preserve compatibility with existing records when changing the Expo presentation or its data access. iOS and web smoke tests apply if a change affects a supported build on those platforms. A separate light theme is outside this pass.

Keep the established routes, ledger operations, Firebase UID and permissions, currency fallback, settings, and backup compatibility. A design change that exposes a ledger or security defect should identify the affected operation and define the fix and regression check before changing financial behavior. Reuse the existing components, stores, icons, and system font to keep the redesign lightweight. Measure any change that adds assets or runtime dependencies against the Android build size and startup baseline.

These are the first usability issues to resolve in implementation:

| Current source behavior | Design decision |
| --- | --- |
| The tab says Activity while the route title says Transactions. The Friends tab also serves contacts and requests. | Use Activity consistently. Use People for the tab and keep Friends, Contacts, and Requests distinct inside it. |
| Home presents Cash in wallets. The Accounts list and the more detailed overview are separate destinations. | Give Home and Profile a clear path to the Accounts hub. Explain cash, debt, investments, and estimated net worth as distinct figures by currency. |
| Credit card balances, card statements, transfers, and statement matches are managed in different views. | Link from the card or account to the next meaningful action. Explain the ledger effect before each commit. |
| Activity's month view and CSV export have different scopes. Export loads complete history and applies its filters and search. | State the actual export scope before sharing. If offering a visible-month export, wire the chosen month explicitly and verify the file contents. |
| Notification inbox, Android permission, reminders, and remote delivery have separate state. | Show the relevant state and recovery action where the user needs it. Background push and verified refund flows depend on the deployed Functions backend and the app's backend flag. See the [backend setup notes](README.md). |

## Source map

Paths under `app/` below refer to Expo Router screens. The filenames are useful entry points for reviewing behavior and should remain stable during a visual pass.

| Area | Screens and components | Behavior to trace |
| --- | --- | --- |
| App shell and identity | `app/_layout.tsx`, `app/(auth)/`, `app/(tabs)/_layout.tsx`, `components/navigation/FloatingTabBar.tsx`, `app/settings/profile.tsx` | Session restoration, sign-in, signup, reset, profile setup, provider linking, tab state, deep links, insets, and Android Back. See `store/auth-store.ts` and `config/firebase.ts`. |
| Home, wallets, and payment methods | `app/(tabs)/index.tsx`, `app/settings/accounts/index.tsx`, `[id].tsx` and `overview.tsx` within Accounts, `components/finance/LinkedMethods.tsx` | Defaults, purpose, account type, balances and currency, linked methods and private tags. See `store/account-store.ts`, `store/currency.ts`, and `store/finance-accounts.ts`. |
| Record and find transactions | `app/transaction/create.tsx`, `app/transaction/[id].tsx`, `app/(tabs)/activity.tsx`, `app/settings/quick-transactions.tsx` | Personal, contact, and shared operations, edit and delete, default wallet, filters, month and complete history, and CSV. See `store/personal-ledger.ts`, `store/contact-ledger.ts`, `store/shared-ledger.ts`, `store/transaction-store.ts`, and the history hooks. |
| Statements, transfers, reconcile | `components/finance/CardStatements.tsx`, `app/settings/accounts/transfers.tsx`, `app/settings/accounts/reconcile.tsx` | Create and apply card payments, partial balances, linked transfer legs, reversal, CSV matching and undo. See `store/finance-accounts.ts`, `store/wallet-transfers.ts`, and `store/reconciliation.ts`. |
| Planner, reports, investments | `app/settings/planner.tsx`, `app/(tabs)/stats.tsx`, `app/category/[key].tsx`, `components/finance/Portfolio.tsx` | Scheduled account, record or skip, monthly category limits, chart scopes, manually priced holdings, cash and position effects. See `store/planner.ts`, `store/planner-dates.ts`, `store/investments.ts`, and `store/investment-math.ts`. |
| People and settlements | `app/(tabs)/friends.tsx`, `app/person/[id].tsx`, `app/settle/index.tsx`, `app/settle/[friendId].tsx`, split controls in transaction screens | Friend versus contact visibility, equal and exact shares, direction and state, requests, receipt, partial or older payments. See `store/friend-ledger.ts`, `store/shared-ledger.ts`, and both settlement ledgers. |
| Notifications | `app/notifications.tsx`, `app/settings/notifications.tsx` | Inbox state and missing targets, local reminders, foreground alerts, platform permission, backend-enabled delivery. See `store/device-notifications.ts`, `store/use-device-notifications.ts`, and `config/backend.ts`. |
| Profile and data | `app/(tabs)/profile.tsx`, `app/settings.tsx`, `app/settings/backup.tsx`, `app/settings/defaults.tsx`, `app/settings/categories.tsx`, `app/settings/profile.tsx` | Personal JSON export/restore, separate CSV import, permission and account boundaries, existing defaults, currency, templates, categories, feedback preferences, and sign-out. See `store/backup.ts`, `store/backup-format.ts`, and `store/settings-store.ts`. |

## Implementation order

Work in runnable slices. For each slice, trace the current route and operation, sketch the common and failure paths, implement in the existing screen hierarchy, then verify against the acceptance checks below. Resolve real ambiguities in balance effects, permissions, or user-visible behavior before replacing controls. For visual alternatives, compare them on one narrow Android viewport with realistic sample data and choose the one that makes the main task easiest to find.

| Order | Work | Done when |
| --- | --- | --- |
| 0. Baseline | Record current app versions, build profile, paths, and Android test access. Capture a reference Home, Accounts, and Add flow if a build is available. Seed a test account with a salary bank, Bills bank, linked UPI and debit methods, card, recurring bill, and INR and USD holdings. Check the sign-in and navigation shell. Record which behaviors are source-reviewed versus observed. | An implementer can reproduce the everyday flow and compare the proposed UI against a known data set. Missing device evidence is recorded with the affected check. |
| 1. Everyday expense | Apply the design tokens and shared input, button, amount, row, and wallet-picker patterns needed for this slice. Update Home and the Accounts entry. Record an expense from a selected account, including a linked method where applicable, and find it again in Activity. Align tab titles and preserve navigation state. | A tester can tell which wallet will be charged, save with the keyboard open, and find the entry with the correct single ledger effect. |
| 2. Accounts and cards | Organize account purposes, card dues, linked methods, transfers, and reconciliation around the Accounts hub. Add contextual links from card and account details. Show currency scope, due versus balance, and preview and reversal states. | A tester can distinguish cash, debt, due amounts, and the effect of recording versus applying a payment. |
| 3. Planner and data | Refine recurring account selection, record or skip, budgets, in-app and device reminders, and the Backup and data entry point. Clarify JSON restore, Activity export, CSV import, and statement reconciliation by their effects. | A tester can choose an account for a recurring bill, understand the next action, preview a restore, and identify which file to use for the task. |
| 4. Investments and reports | Improve broker cash and holdings views, position and price entry, opening holdings and CSV preview, Stats, and category drill-down. Revisit the estimated net worth display with loaded and partial data. | Account balances, holdings, income and spending can be understood by currency. Manual valuation dates and report scopes are clear. |
| 5. People, identity, and system surfaces | Refine contacts, friends, shared expenses, settlements, password reset, linking, inbox, notification preferences, and remaining settings. Review tabs, dialogs, motion, and feedback on device. Retest older account and legacy settlement paths. | A tester can recognize who owes whom, follow a request or payment to the right outcome, recover sign-in, and distinguish inbox from Android delivery. |

Keep the common Add flow fast and apply progressive disclosure where it reduces input. Review templates and defaults with Add, and category management with Stats and Planner. Use neutral example records in design captures. For a usability pass, give a tester tasks such as “log this UPI grocery purchase” or “tell me how much I owe on my card and when it's due.” Observe their first choice, what they expect to change, and whether they can recover from a mistaken selection. Put screenshots, relevant references, and findings with the implementation review where they support a decision.

## Skills and tools by task

The workspace audit found no Expo, Taste, or Budgett-specific skills exposed in the current skill catalog. The official Expo catalog has the skills listed below. Use the smallest relevant set if available in the implementation session, or use the repo and SDK 54 docs. If adding official Expo skills would help a later implementation task, use the setup supported by the active agent. Expo documents a Codex plugin path. [Expo skills and setup](https://docs.expo.dev/skills/), [Expo SDK 54 documentation](https://docs.expo.dev/versions/v54.0.0/)

| Work | Optional skill | How to apply it here |
| --- | --- | --- |
| Identify Expo constraints | `expo-overview` | Check SDK, Router, and build setup against the installed package versions. |
| Theme and control design | `expo-design-system`, `expo-native-ui` | Apply Android-appropriate guidance to `constants/theme.ts` and existing controls. Preserve the current component and icon stack unless a concrete gap calls for a change. |
| Tabs, sheets, links, and Back | `expo-router` | Work from the actual layouts and hrefs. Test focus, modal dismissal, and returning from record details. |
| Press, gesture, and transition feedback | `expo-animation` | Reuse Reanimated and current feedback infrastructure when motion makes a state change easier to understand. |
| Loading, retry, and offline states | `expo-data-fetching` | Adapt state guidance to the existing Firebase queries and Zustand stores. Inspect listener and paginated-history status before promising offline behavior. |
| Native dev/testing and distribution | `expo-dev-client`, `eas-app-stores` | Use for development-client or store work when that task is in scope. Start with existing EAS profiles and available Android devices. |
| Optional visual critique | `design-taste-frontend` | The skill targets the web. Any useful hierarchy or density prompts can inform critique. React Native implementation follows current app and SDK constraints. [Taste Skill repository](https://github.com/Leonxlnx/taste-skill) |
| Accessibility and financial regression | Android accessibility tools and the checks in these docs | Review with TalkBack, contrast tools, current Node tests, and isolated Firebase fixtures as appropriate. See [design accessibility criteria](DESIGN_SPEC.md#accessibility-and-motion) and [financial checks](#financial-regression-checks). |

Dime and Material 3 can guide visual hierarchy and interaction. Use Mobbin or Page Flows only when a specific pattern needs investigation, and inspect its entry, error, and completion states. Describe the pattern and adapt it to Budgett. The theme, design spec, walkthroughs, and regression checks already capture project-specific UX guidance. Keep those in sync as the app evolves.

## Financial regression checks

Run the checks for any affected flow. Compare the visible result and the ledger state before and after create, edit, delete, reversal, cancellation, retry, and reopening where those actions apply. Use synthetic users and records for screenshots and isolated integration checks.

| Scenario | Expected result |
| --- | --- |
| Salary, groceries, and linked method | Salary increases the selected bank balance once. A purchase via linked UPI or debit reduces that funding wallet once, appears in the correct category and currency, and keeps the private method label out of shared views. A separately funded UPI wallet remains distinct. |
| Credit purchase, statement, and repayment | A card purchase contributes to spending once. Recording repayment adjusts source and card balances through one transfer, and applying an existing payment to a statement only adjusts the statement allocation. Remaining due is accurate after a partial payment or retry. |
| Mixed-currency transfer and matching | Each transfer leg keeps its entered amount, sign, and wallet currency. Reports exclude both legs from earnings and spend. Reconciliation confirms or undoes a match per account without modifying balances. |
| Recurring and budgets | The selected account is visible. Posting one occurrence adds one transaction, and skipping advances the schedule. Currency, date boundaries, category progress, and behavior when the wallet is unavailable remain correct. |
| Broker cash and positions | Opening a holding records the starting position. Funding, buy, sell, and dividend follow the current ledger rules. A new price changes valuation without changing cash. INR and USD totals stay separate. |
| Contact, split, and settlement | Direction labels reflect the ledger. Equal and exact shares add up, including rounding. A request leaves wallet balances as recorded. Partial and full payments apply exactly once. Legacy and verified receipt paths display their actual capabilities and state. |
| History, export, backup, and import | Pagination and filters keep scope visible. Exported CSV matches the scope shown. Personal backup restores only eligible missing records for the same UID, preserves existing balances, and remains safe to retry. CSV transaction import previews duplicates and skipped rows before writes. |
| Session and alerts | Password reset, returning sign-in, and authenticated Google linking preserve access to the same UID and records. Notification opt-in, denial, in-app alerts, reminder links, and unavailable remote delivery display the correct state. |

Use a previously created untagged wallet and one legacy backup or settlement fixture to cover existing records. Test double taps, interrupted writes and retries against a disposable dataset when a change touches write paths. Interpret partial query results and errors explicitly before trusting a displayed total.

## Verification and release

1. **Code and data.** For app changes, run `npx tsc --noEmit`, `npm run lint` or lint on the touched files, and `node --test tests/*.test.mjs` as applicable. The existing Node suites cover ledger arithmetic, backup/planner, and investment math. Use Firebase emulators with an isolated demo project and synthetic users for data-operation and rules checks. Use a signed test build against an appropriate test environment for features that need real Google credentials or Android delivery.
2. **Visual and interaction.** Compare before and after on small and typical Android displays. Verify large text, TalkBack, reduced motion, keyboard, hardware or gesture Back, pressed and disabled states, empty and populated data, and slow or failed loading. Capture synthetic data only. Check cancel, permission denial, missing targets, and recovery. Record any case missing device or backend evidence.
3. **Build and identity.** For install testing use the existing EAS `preview-arm64` APK for compatible phones or `preview` APK for other test devices. Use `production` AAB for Play testing. Check the installed package and the selected EAS environment's Firebase values and OAuth configuration for the signing certificate. Check standard, adaptive, and themed launcher variants where applicable. Verify splash branding on a fresh install and an upgrade over a prior build using a test account. A JS export is a bundle check. Native sign-in, launcher assets, and device notifications need an installed build.
4. **Size and readiness.** Compare the same build profile and architecture, and record artifact size separately from download or installed size. Check cold start and long-list responsiveness after dependency, asset, or navigation changes. Review any Firebase query and index changes against the target environment. Firebase indexes, Rules, Functions, and billing follow a separate release scope when needed. [Current project setup and release notes](README.md)

A slice is complete when it supports its user task through the normal entry point, the money and identity checks relevant to it pass, and the post-action and failure states are usable. Document any device or deployment checks still outstanding before describing the feature as verified.
