# Budgett design specification

This specification proposes an Android-first redesign of the existing Expo app. [UI_PLAN.md](UI_PLAN.md) maps the design to routes, implementation phases, and checks.

Budgett should help someone answer three questions quickly. What money do I have available, where did it go, and what needs attention next? Use Dime's restraint as a reference for typography and lists, and borrow selectively from Material 3 for shape, feedback, and native interaction. Create layouts around Budgett's own data and workflows. Keep the yellow tile with the red Budgett B as the launcher and splash identity. The first pass uses the app's current dark theme. Light and system themes are a separate design decision. [Material Design 3](https://m3.material.io/)

## Visual system

Use [the existing theme](constants/theme.ts) as the source for color, type, spacing, shape, and motion. Start with the dark canvas and lavender interactive accent already in the app. Use warm yellow in the brand mark and reserve warning treatments in the interface for states with a matching label. Use sage and rose as supporting signals for income and expenses. Keep unclassified totals, transfers, and liabilities neutral or explicitly labeled. Category colors can identify categories in icons and charts. Use tonal surfaces for sections and sheets, separators for lists, and a solid primary action when a gradient adds no hierarchy.

| Role | Starting range | Use |
| --- | --- | --- |
| Main balance | 34–40 sp | One lead figure with its scope and currency adjacent |
| Screen title | 26–30 sp | Clear route heading |
| Section title | 18–20 sp | Group headings such as Card payments due |
| Row amount | 16–20 sp | Compare values across transactions and accounts |
| Body and labels | 14–16 sp | Forms, buttons, row descriptions |
| Supporting text | 12–14 sp | Dates and secondary metadata |

Use the system font, tabular figures where supported, and consistent amount alignment. Let long titles, account names, and amounts wrap or stack when needed. Critical values retain their sign, decimal precision, and currency at larger text settings. Use an 8 dp spacing rhythm with 4 dp adjustments. Start with 8–12 dp corners for small controls, 16 dp for grouped surfaces, and 24 dp for sheets. Reserve pill shapes for selected filters or similarly compact controls. Verify legibility with the actual theme pairings, including muted labels on raised surfaces.

## Navigation

| Destination | Main job | Secondary destinations |
| --- | --- | --- |
| Home | See available money and what needs attention | Accounts, upcoming items, monthly totals, inbox |
| People | See who owes whom and manage relationships | Friends, Contacts, Requests, person detail, settlements |
| Activity | Find, inspect, and export recorded activity | Date, search, accounts, filters, transaction detail |
| Stats | Understand spending, income, and budgets by period | Category detail and budget settings |
| Profile | Manage preferences, identity, and data | Accounts, Planner, Backup, Security, notification settings, categories, defaults, quick transactions |

Keep the existing central Add action with a clear accessible name. Use **Activity** in both tab and route titles and use **People** as the tab label, with Friends and Contacts inside it. Preserve route names and links. Give Home and Profile a clear link to the same Accounts hub. Use a single canonical destination for each detail or settings task while keeping shortcuts from relevant contexts. Keep tab scroll and filter state when users switch away. Back closes the keyboard or top modal as appropriate, then returns to the originating view. Missing or inaccessible deep-link targets offer a safe route back.

## Screen and interaction contracts

### Home and accounts

- Lead Home with **Cash in wallets** by currency. This includes recorded cash, bank, and other cash-like wallets. Credit balances and broker cash belong in their own sections. If several currencies exist, list them separately with their codes. Place a clear Accounts link beside the summary.
- In Accounts, show cash, card debt, investments, and estimated net worth per currency. Explain that net worth uses recorded balances and the latest prices entered for holdings. Credit debt derives from the credit wallet balance. Upcoming statements are a separate due schedule. Display loading or partial data where a calculation lacks inputs.
- Make named accounts and their purposes easy to scan. Show type, account name, currency, and signed balance. Pair a purpose like Salary or Bills with the account name so a picker remains usable even if several accounts share a bank. Give a new user one obvious Add account action. Budgett supports INR, USD, EUR, and GBP. Explain that an assigned currency stays fixed and that older untagged wallets use the app default until assigned. Explain the impact of balance edits or account removal before applying them.
- Group upcoming card dues and recurring entries by date when both are available. Show amount, currency, and the relevant account alongside actionable statuses. Show a meaningful next step when a section is empty. Show individual recorded transactions in Activity.

### Transaction entry, details, and activity

- Start with the common expense path. Present type, amount and currency, account, category, and date clearly. Show the selected default account in the form. Keep Save reachable above the keyboard and describe what a save does using labels such as **Save expense** or **Record payment**. Income, split, contact, and transfer flows show the fields and validation their operations require.
- A linked UPI handle or debit card is an optional payment method under its funding account. Show **Paid from Salary account · via UPI** or the equivalent in the form and private detail. A method affects the underlying wallet once. A separately funded UPI wallet retains its own balance. Use nicknames and optional last four for debit cards. Keep method metadata private in shared views and avoid collecting full card numbers, PINs, or banking credentials.
- Show split total, payer, participants, and the user's share together before saving. Open exact-share controls when needed and state the amount left to allocate. Contact entries explain who owes whom and show which account changes when an account is involved. Use defined ledger operations for edit, delete, and reversal.
- Keep a recoverable draft after validation or write failure. Disable repeated submits while saving, announce success after completion, and take the user to a useful next state such as the saved row in Activity or the originating account. Confirm changes to transactions that affect other balances or linked records with the consequence in plain language.
- Group Activity by date. Rows show an identifying name, category or type, signed amount, and useful account or person context. Keep transfer history reachable from Accounts and identify both accounts and their roles on a transfer. Show current date range, active filters, and whether more history is available. Separate empty history, no filter matches, and failed loading.
- Label Activity CSV export with its effective date range and filters and describe the records included. Preserve search, filters, and scroll when returning from detail. Keep export, editing, and destructive actions visually distinct.

### Transfers, card statements, and reconciliation

| Flow | UX contract |
| --- | --- |
| Wallet transfer | Show source, destination, date, both amounts, and currencies before commit. For separate currencies, enter each side's actual amount. Explain that Budgett records a transfer already made. Exclude both legs from income and spending. Expose linked details and reversal through the supported transfer operation. |
| Credit card purchase | Explain that the purchase records spending and increases card debt. Distinguish **Current card balance** from **Statement amount due**. |
| Card payment | Show source account, card, payment amount, remaining statement amount, and due date where applicable. Recording a payment creates a transfer. Applying an existing eligible payment to a statement allocates it without a second balance change. Show paid, partial, and overdue states with text. |
| Reconcile statement | Select the account before importing statement lines. Explain that CSV needs Date and Description plus either signed Amount or Debit and Credit. Preview dated entries, amounts, and suggestions based on the same signed amount within three days. Let the user confirm or undo a match. Matching records a reconciliation status and leaves the ledger amounts as recorded. Each transfer leg reconciles against its own account. |
| Import transactions | Offer separately in Backup and data. Preview which rows will create ledger entries, duplicates and unsupported rows, destination wallet, and currency before confirmation. Show a result with counts and any errors so the user knows what to retry. |

### Planner, stats, and investments

- **Recurring entries.** Show expense or income, amount, next date, weekly/monthly/yearly schedule, and funding or receiving account. Allow a quick account change within the same currency. For another currency, use the editor and ask for the amount in that currency. A reminder opens Planner for review. Use **Record entry** for a due item and **Skip this occurrence** to advance the schedule. A missing account offers a picker or an edit path. Removing the schedule leaves earlier transactions in history.
- **Budgets.** Show category, currency, month, spent, and remaining or over by amount. Identify a monthly recurring limit in its editor. Link the progress row to the relevant category or a filtered activity view when possible. Mark a report whose records are still loading or incomplete before presenting a final result.
- **Stats and category detail.** Lead with period, currency, and a readable total or short summary. Include a textual breakdown of each chart's key data and a clear category drill-down. Distinguish a genuine zero from incomplete history. Label spending and recorded income separately and keep transfers outside those totals. Follow the app's per-wallet currency rules and legacy currency fallback. Show report coverage for any selection or export.
- **Investments.** Separate broker cash and holdings. Show position, units, value, currency, manually entered price, and price date. Give clear paths for funding, opening holdings, buy or sell, dividends, and price updates. Preview cash and holding effects for buys and sells, and show realized and unrealized gains separately where supported. Opening holdings and the opening-holdings CSV preview explain how the positions get established. Avoid implying live quotes or connectivity to brokers.

### People, splits, and settlements

- Separate a friend who uses Budgett from a private contact. Show **You owe Maya**, **Maya owes you**, or **Settled up** with an amount and currency where applicable. Shared expense amounts use Budgett's default currency, so show its code near the total. A person detail groups open items and history. Clearly separate pending requests from recorded balances, and give bulk actions a visible selection count and impact summary.
- Distinguish **Request settlement**, **Record payment**, and **Confirm receipt**. A request creates a request only. A record of payment identifies payer, receiver, account, and remaining obligation. State whether confirmation is pending. Label partial payments and branch-specific cancellation/refund status only when supported. If an older payment lacks a verified receipt, present its actual state and direct the user to review it. Budgett records transactions and obligations. Money movement happens separately.

### Sign-in, notifications, and backup

- Keep email/password and Google entry points where the build supports them. Password reset should retain the entered email, explain that the user should check for a reset email, and offer a path back to sign-in. Use a generic response where account existence is unknown. For an account already using email/password, the linking path is **Profile → Security → Connect Google** after authentication. A Google-first user can add a password through the supported reset flow. Returning users with a stored profile go straight to their records. Preserve the existing UID and explain how to recover when credentials already belong to another identity.
- Distinguish the **in-app inbox** from **device notifications**. Explain what reminders are available before requesting permission and give a Settings path when permission is blocked. Show recurring and card-due reminders as device-scheduled where enabled. Distinguish foreground shared activity alerts from background delivery. Show background push only for builds and environments with that capability. Keep lock-screen copy generic enough to avoid revealing balances or payment details. Failed or outdated notification links have a safe fallback.
- Label the JSON export **Personal backup**. Explain its contents, keep it distinct from an Activity CSV, and show a destination or share sheet result when available. For restore, preview affected and skipped records before confirmation. State that restore fills gaps for the same account, preserves existing wallet balances, restores missing wallets with their saved balances, and covers personal records. List shared splits and settlements separately as outside the restore scope. Use clear completion and partial-failure states.

## Shared components and UI states

Evolve [the existing UI components](components/ui) in place. Prioritize button and input states, amount display, list rows, account picker, grouped settings pages, dialogs, and feedback. Standardize a pattern when it serves more than one real flow. Keep the important content near the top of the page, and use disclosure for optional fields and advanced actions. Present persistent validation beside the field. Use a toast for brief status and a dialog for a decision with a material consequence. Restore focus to the trigger or the next relevant control when a dialog closes.

| State | Expected treatment |
| --- | --- |
| First load | Keep the heading and show a short loading state where values will appear. Avoid showing zero before data arrives. |
| Refresh or cache | Preserve usable content and show refreshing, offline, or incomplete status when the data layer supports it. |
| Empty | Explain the specific missing data and give one relevant action. |
| Invalid, unavailable, or partial | Explain what happened, retain the user's input, and give a concrete recovery action. |
| Saving or syncing | Prevent accidental repetition. Distinguish local, pending, and completed status when the app can observe them. |
| Success | Confirm what was saved or changed and leave the user in context. |
| Risky action | Show the affected item, amount and currency where relevant, consequence, and a clearly labeled confirmation. Offer undo only where the underlying operation supports it. |

## Accessibility and motion

- Give every interactive target at least 48 × 48 dp on Android, including icons, list actions, filters, and tab buttons. Keep adjacent hit areas distinct and use TalkBack to verify the control name, role, selected or disabled state, and reading order. [Android accessibility guidance](https://developer.android.com/guide/topics/ui/accessibility/apps)
- Check normal text at 4.5:1, qualifying large text at 3:1, and important control boundaries, state indicators, and meaningful graphics at 3:1 where the criteria apply. Pair color with words, signs, icons, or selection states. Test status, warning, and error roles on their real surfaces. [W3C text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), [W3C non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
- Test a narrow viewport and larger Android display and font settings. Avoid clipping monetary values and control labels. Keep system bars, sheet actions, focus, and the Save button usable with the keyboard open and with Android Back. Give charts a readable equivalent. Use the app's currency formatter and unambiguous dates.
- Use native route transitions and short press feedback first. Treat 120–180 ms as a starting range for feedback and 180–280 ms for small layout changes. Respect reduced motion by simplifying transitions and making content available immediately. Haptics follow the app preference and supplement visible or accessible feedback. Skip animated counting on changing totals and avoid list-wide entrance effects.

## Design acceptance

On a representative Android screen, a tester should be able to identify the amount, currency, account, and status of a financial item at a glance. They should also be able to log an expense from the intended account, find it again, and tell what changed. Before calling a flow complete, check its empty and populated views, keyboard and Back behavior, enlarged text, TalkBack, and failure recovery. Follow the data and device checks in [UI_PLAN.md](UI_PLAN.md#verification-and-release).
