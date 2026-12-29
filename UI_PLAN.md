# Budgett UI redesign and implementation plan

See [fix_plan.md](fix_plan.md) for the later restoration decisions on navigation, Accounts, appearance, and forms.

This is the standalone design and execution brief for rebuilding Budgett's Android interface. It includes the visual decisions, screen requirements, implementation sequence, skills, and checks. The implementation target is the existing Expo app, currently Expo SDK 54, Expo Router 6, and React Native 0.81. Firebase, Zustand, and Reanimated are already part of the app. Android continues to use package `com.budgett.app`. The separate `budgett_kotlin/` app has overlapping data, so preserve compatibility with its existing records.

The redesign succeeds when someone can open Budgett, tell how much cash they have and what is due, compare all their accounts, and log an expense from the correct account in a few obvious steps. The signature elements are a warm wallet hero, a demo-inspired Accounts screen, a detached four-tab pill, and an amber Add button that stays reachable while browsing.

## 1. Design direction and references

Build new screen compositions around Material 3 Expressive. Use one strong focal point per screen, tactile shapes with a clear purpose, and restrained motion that carries selection or context. Use warm light surfaces with deep pine in the primary design previews. Develop the dark treatment with the same hierarchy and a deep ink canvas. Retain the existing yellow tile with the red Budgett B for the launcher and splash.

| Reference | What to adopt | Where to apply it |
| --- | --- | --- |
| N26 wallet | One prominent balance and a small set of labeled actions | Home and account detail |
| Sumeria wallet | A tactile hero and the spacing between a detached nav pill and its neighboring action | Home and the dock |
| Orange spending dashboard | An expressive trend surface with period, total, and a selected-point label integrated into it | Stats trend |
| Yellow multi-currency and savings concept | Explicit currency codes, a lead balance, and compact progress summaries | Accounts currency selector and budgets |
| Pastel category report | Segmented ring, ranked rows, and clear selected-category emphasis | Stats categories |
| Venzer | Deep tonal hero against a soft canvas, with a layered outer edge | Home |
| Pokco | Plain-language balance labels, an upcoming-obligations block, and consistent light and dark hierarchy | Home, Planner, and dark theme |
| Demo at 0:00–0:00.66 | Large account total over stacked, color-coded strips with balances aligned on the right | Accounts |
| Demo at 0:01–0:12 | Chart selection that carries context into detail and a clear amount/share breakdown | Stats to category detail |
| Budgett at Git commit `bbb5976` | The floating pill and independent right-hand Add button | Dock geometry and action placement |

Use the references for layout, hierarchy, and motion. Draw original Budgett shapes and artwork. Keep the amount as live, selectable-by-accessibility text over a legible surface. The existing icon set and system font cover the first pass. If an original hero image materially improves the prototype, use one optimized asset and measure the effect on the Android artifact. [Material 3 Expressive](https://m3.material.io/get-started), [Material 3 shape](https://m3.material.io/styles/shape/overview-principles), [Material 3 typography](https://m3.material.io/styles/typography/applying-type), [Material 3 motion](https://m3.material.io/styles/motion/overview/how-it-works)

### Visual tokens

| Role | Warm light | Dark | Use |
| --- | --- | --- | --- |
| Canvas | `#F7F5EE` | `#121916` | Screen background |
| Surface | `#FFFDF8` | `#1C2722` | Dock, grouped rows, and sheets |
| Tonal surface | `#E8EDE4` | `#283830` | Secondary panels and selection |
| Text | `#17231F` | `#F4F3E9` | Titles, labels, and neutral values |
| Supporting text | `#485B51` | `#BDCEC2` | Dates, descriptions, and account type |
| Control outline | `#78877C` | `#83968A` | Meaningful edges and focus |
| Hero / on hero | `#163F35` / `#FFF6DF` | `#AEE3C2` / `#152B21` | Home balance |
| Add / on Add | `#FFCE66` / `#2A210E` | `#FFCE66` / `#2A210E` | Add and key capture actions |
| Income / expense | `#236B43` / `#99392E` | `#AEE3B2` / `#FFB8AC` | Directional amounts and feedback |
| Warning | `#784200` | `#FFD28F` | Overdue and attention states |

- Use muted mint, apricot, lilac, and stone for account strips. Define a matching foreground and dark variant for each tint. Account names, type icons, and explicit statuses carry identification.
- Use 40–46 sp for lead balances, 28–32 sp for destination titles, 18–22 sp for section titles, 16 sp for rows and comparable amounts, and 12–14 sp for dates and currency codes. Use tabular numerals where supported. Keep the full value and sign visible. Stack long amounts under the name when necessary.
- Use 16–20 dp screen gutters, 12–16 dp row padding, 24–32 dp between major sections, and a 4–8 dp gap between account strips. Start with 32–36 dp hero corners, 16–20 dp account strip corners, and 32 dp top corners for sheets. Use full rounding for the dock, month selection, and compact filters.
- Use shallow tonal separation on ordinary content. Reserve elevation for floating controls and overlays. Keep account rows quiet enough to scan. The Stats trend may use one controlled tonal wash, with data labels on solids.
- Use the [motion and interaction specification](#motion-and-interaction-specification) for the nav selection, Add handoff, month selector, charts, and feedback states.
- Measure normal text at 4.5:1 and qualifying large text, meaningful control edges, and chart marks at 3:1 where applicable. Check actual token pairs in each theme and state. Make Android touch targets at least 48 × 48 dp. [Android accessibility guidance](https://developer.android.com/guide/topics/ui/accessibility/apps), [W3C text contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), [W3C control and chart contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)

### Navigation contract

Show four equal, stable tab destinations in order: **Home**, **Accounts**, **Activity**, **People**. The pill is opaque, fully rounded, and starts at 64 dp high with 16 dp side gutters and 8–12 dp above the bottom safe-area inset. Each tab has an icon, a label, and a visible selected state. Keep the labels readable as type grows.

Place Add in a separate 60 × 60 dp amber control to the pill's right with a 10 dp gap. Use a plus icon and the accessible name **Add transaction**. Its slightly squared Expressive shape differentiates it from the pill. At widths or font sizes that squeeze the four labeled targets, let the pill take the full available width and move Add 10–12 dp above its trailing edge. The adjustment follows the measured space and font scale.

```text
╭────────────────────────────────────╮    ╭──────╮
│ Home   Accounts   Activity   People│    │  +   │
╰────────────────────────────────────╯    ╰──────╯
```

Keep Add fixed while scrolling the primary tabs and signed-in browse details, including accounts, transactions, and reports. On a detail without a tab pill, anchor Add above the safe area or any local footer action. Give scrollable content bottom padding for the full occupied height plus breathing room. Entry, active editing, and modal decisions hand control to the foreground action and restore the global Add on exit. A standard Add starts with the resolved default spending account. **Record from this account** may supply an eligible preselection, visible in the form.

Open **Stats** from Home's monthly summary and Activity's report link. Open **Profile** from the labeled Home avatar and an Accounts header link. Keep the in-app inbox reachable from Home. Preserve existing deep links and return paths. Keep tab state, selected month, filters, and scroll position on return. Android Back dismisses the keyboard or top overlay where applicable, then returns to the originating view. Missing or inaccessible records offer a clear route back.

## 2. Implementation workflow, skills, and motion

Work in runnable slices on the current Expo project. Use the baseline in phase 0 before edits. At the start of each slice, trace the route, subscribed data, and write operation in the repo. Sketch populated, empty, loading/partial, and retry states where they affect layout. Implement through the normal route, then check the result with the same fixture before moving to the next slice. Reuse existing stores, queries, adapters, and ledger commands. Add a shared component when it serves multiple real screens or owns a real behavior such as safe-area placement.

### Core Expo skills

| When | Skill | How to use it in Budgett |
| --- | --- | --- |
| Baseline and implementation setup | `expo-overview` | Identify the installed Expo SDK, Router, Android support, and native setup. Use its guidance to choose the focused skills for the slice. |
| Light and dark theme, typography, and shared controls | `expo-design-system` | Build semantic color, size, shape, type, and motion tokens in `constants/theme.ts` and migrate shared controls in `components/ui/`. Review every control's actual states and contrast. |
| Native screen layout, input, and platform feedback | `expo-native-ui` | Apply Android-friendly layout, safe areas, keyboard behavior, tap targets, and platform feedback to Home, Accounts, Add, and sheets. |
| Accounts tab, floating dock, browse details, and links | `expo-router` | Trace the root and tab layouts, existing hrefs, and notification destinations. Verify tab focus, modal dismissal, system Back, and return to the same list position. |
| Dock selection, Add, month and chart motion | `expo-animation` | Define the trigger, stable layout, animated property, interruption behavior, and reduced-motion result for each transition. Implement the motion table below with the installed Reanimated stack. |
| Loading, history, cached data, and retry | `expo-data-fetching` | Translate each UX state to the existing Firebase listeners, paginated reads, or Zustand state. Show stale and partial data honestly. Reuse the repo's data access and ledger commands. |
| Debug or inspect a native preview | `expo-dev-client` | Work from the existing development client profile when native configuration or an installed dev build is needed. |
| Signed testing, packaging, and release | `eas-app-stores` | Apply the existing preview and production profiles for the specific test or release stage. Verify package identity, environments, signing, and native behavior using section 7. |

Start with the current environment's skill inventory and open the relevant skill instructions before the slice. Confirm that examples fit Expo SDK 54, Expo Router 6, and the installed package versions. If a skill is unavailable, consult its official source, the matching SDK documentation, and the repo. The Expo catalog documents optional Codex setup. Use the smallest set that covers the current work, and treat skill recommendations or installation commands as separate from app dependencies. [Expo skills catalog and setup](https://docs.expo.dev/skills/), [Expo SDK 54 documentation](https://docs.expo.dev/versions/v54.0.0/)

### Visual direction, UX, accessibility, and performance skills

| Skill or resource | Use it for | What to bring into this project |
| --- | --- | --- |
| Taste Skill (`design-taste-frontend`) | Art direction and visual critique in phases 1 and 2, plus the screenshot review | Use its eye for hierarchy, spacing, and original assets to review the Home hero, account-strip rhythm, and floating dock. Its browser and web implementation advice applies to web work. Translate visual findings into the Material 3 and Android approach already defined here. [Taste Skill](https://github.com/Leonxlnx/taste-skill) |
| UI UX Pro Max (`ui-ux-pro-max`) | Mobile interaction review before a flow is built and again before delivery | Use the React Native and Android guidance for forms, navigation, safe areas, typography, touch/focus states, and loading and recovery. Review Home → Accounts, Add → receipt, and Activity → CSV separately with Budgett's own terminology and financial rules. [UI UX Pro Max mobile guidance](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/blob/main/.claude/skills/ui-ux-pro-max/SKILL.md) |
| Material 3 Expressive and Android accessibility | Platform-specific UI decisions and acceptance | Use Material's shape, typography, selection, and motion guidance to define native surfaces. Verify contrast, target size, labels, focus, and state with Android settings and TalkBack. [Material 3 Expressive](https://m3.material.io/get-started), [Android accessibility](https://developer.android.com/guide/topics/ui/accessibility/apps) |
| Vercel React Native Skills (`vercel-react-native-skills`) | Targeted performance review when Activity, Accounts, or charts show jank | Start with the existing list components, row rendering, subscriptions, and animated properties. Confirm problems on the target device and measure improvements before changing libraries. [React Native Skills](https://github.com/vercel-labs/agent-skills/tree/main/skills/react-native-skills) |
| Video Understanding and supplied references | Reference analysis when refining layouts or choreographing transitions | Recheck the opening account stack for alignment and density. Review the chart-to-detail handoff for visual continuity. Use the reference table in section 1 to decide which traits to carry into Budgett. |
| ImageGen, if a prototype needs original artwork | A distinct, optimized material detail for the Home hero | Keep the amount, labels, and actions as native live content. Review the artwork in both themes and measure the shipped asset. |
| Android device tools, Node tests, and Firebase emulators | Validate accessibility, financial effects, and performance | Review the signed build with device settings and TalkBack. Use synthetic records to verify ledger behavior, permission boundaries, and recovery. |

Use the approved Budgett brief for product and visual decisions, and Android and version-matched Expo documentation for platform behavior. Taste and UI UX Pro Max supply different kinds of critique. Use Taste to refine the composition and UI UX Pro Max to check whether the task is easy to understand and complete. Review one populated screen plus its empty and interrupted states before repeating a pattern throughout the app. Capture the reference, the Budgett implementation, and one reason for each material choice in the slice review. Use synthetic amounts and identities for screenshots.

### Motion and interaction specification

The animation pass belongs inside each feature slice. Use `expo-animation` for implementation and the foreground/background transitions defined by the existing Expo Router stack. Start from the `Motion` tokens in `constants/theme.ts`, `useReducedMotion` in `app/_layout.tsx`, and Reanimated 4.1.x, which is already installed. Use timing for opacity and tint changes, a damped spring for position or press scale where helpful, and platform-native behavior for keyboard and stack transitions. The times below are starting points to tune on a modest Android device. [Material 3 motion](https://m3.material.io/styles/motion/overview/how-it-works), [Reanimated timing](https://docs.swmansion.com/react-native-reanimated/docs/animations/withTiming/), [Reanimated spring](https://docs.swmansion.com/react-native-reanimated/docs/animations/withSpring/)

| Interaction and source | Motion and purpose | Behavior to preserve |
| --- | --- | --- |
| **Detached dock** in `components/navigation/FloatingTabBar.tsx` | Move the tonal selected indicator to the new tab with a short, damped spatial spring or about 180–220 ms of timing. Tint or crossfade the active icon lightly. | The pill, labels, Add position, and hit targets stay anchored. Selection and screen change are immediate. Rapid taps follow the most recent tab. |
| **Global Add and form handoff** in the signed-in shell and `app/transaction/create.tsx` | Use a restrained pressed scale or tint for 90–120 ms and the native modal/push handoff. If a custom entrance improves clarity, start with 12–16 dp of travel and about 220 ms of timing. | One route opens per press. Android Back, keyboard focus, and the entry field work even when opening or closing is interrupted. The dock yields only while the foreground form owns the action. |
| **Wallet hero and Accounts strips** in Home and Accounts | Use subtle press feedback to show the destination and the standard stack transition into detail. A small highlight or tint is enough for the account row. | Balances appear at their recorded value and update directly. Refresh or reconnect keeps row positions and the visible list stable wherever the data supports it. |
| **Rounded month selector** in `components/activity/MonthPicker.tsx` | Follow native horizontal snapping on swipe and visibly select the month that settles. For taps, center the selection with a short native scroll and update its rounded tonal indicator. | Keep the existing scroll-to-selection guard when adapting it. Swipe, tap, and programmatic centering each resolve to one month. Scroll progress itself does not re-run the history query. |
| **Sheets, filters, segments, and account pickers** in `components/ui/` | Use one standard short slide/fade for elevated sheets, and about 120–160 ms of tint or indicator movement for a compact control. Prefer a native sheet transition where available. | Keyboard, focus, Android Back, and cancel behave independently of the animation. Large text keeps labels and targets visible. Return focus to the opening control where appropriate. |
| **Stats chart and category detail** in `app/(tabs)/stats.tsx`, `components/charts/`, and `app/category/[key].tsx` | Highlight the selected mark and its label. Carry the category color into the detail header with a short crossfade or standard stack transition. For Categories ↔ Trend use a small crossfade around 160–220 ms. | Use the existing chart stack. The value, period, and currency stay stable and the textual breakdown is always available. The animation never substitutes for selection, legend, or drill-down. |
| **Saving, due, and receipt feedback** in Add, Planner, and detail | Start the busy state when the request starts. After confirmation, show the new status and optionally a brief check fade. Use the existing feedback preference and `store/transaction-feedback.ts` where supported. | Keep the draft on failure. Trigger confirmation from the result of the write. Error text and pending/overdue labels remain legible without animation or haptics. |

Keep animation execution local to the relevant view. Use shared values and UI-thread styles for repeated transform and opacity work, and React state for committed selection and business state. Choose either native navigation motion or a custom entrance on the same interaction to keep the handoff predictable. Give continuously moving indicators one measured layout and update it when insets, width, or font scale change. Prefer stable row layouts and static loading placeholders for long lists. Use a decorative shape transition only where the target remains fixed and the result stays clear on slower hardware.

Apply Reanimated's system motion preference where available. In the reduced-motion path, update selection immediately, skip timed programmatic scrolling where possible, use the final sheet or screen state, and keep status labels and layout identical. Review both paths from a cold launch after changing the system preference. Keyboard, navigation, loading, and write logic must finish without waiting for an animation callback. [Reanimated accessibility](https://docs.swmansion.com/react-native-reanimated/docs/guides/accessibility/), [Reanimated reduced-motion hook](https://docs.swmansion.com/react-native-reanimated/docs/device/useReducedMotion/)

**Motion checks before delivery.** On an Android preview, verify each move at normal speed and with reduced motion. Tap between tabs rapidly, open Add and press Back immediately, interrupt a month swipe with a tap, reopen filters with the keyboard still active, change chart categories during a refresh, and retry a failed save. Confirm there are no second opens, double writes, jumpy edge insets, lost focus, stale indicators, or clipped amounts. Compare list scrolling and cold start against the baseline if effects or assets change.

## 3. Build sequence

| Phase | Deliverable | Why this order |
| --- | --- | --- |
| 0 | Current app baseline and a reusable synthetic fixture | Distinguish a redesign regression from existing behavior |
| 1 | Light/dark theme and four-tab browse shell | Give the first visual screens real navigation, insets, and shared sizing |
| 2 | Home → Accounts → account detail prototype with working data | Validate the main visual direction and the new Accounts destination |
| 3 | Persistent Add → saved transaction → Activity | Prove the most common write flow and its recovery states |
| 4 | Account operations, Planner, investments, and Stats | Extend a verified navigation and money model to deeper finance tasks |
| 5 | People, identity, settings, backups, and notifications | The remaining destinations share the same shell and state treatments |
| 6 | Android verification and release evidence | Separate source and bundle checks from signed-device results |

### Phase 0 — Record the starting point

1. Check `package.json`, `app.json`, `eas.json`, the active Android build environment, and available test devices. Record which test results come from sources, a local emulator, an Android device, or a signed test build.
2. Trace `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, `components/navigation/FloatingTabBar.tsx`, and the account routes. At the current baseline, Accounts is under Settings, Stats and Profile are visible tabs, Add is inside the current bar, and `app.json` sets dark appearance. Look at Git commit `bbb5976` for the earlier component's separate Add placement.
3. Use a synthetic user in an isolated test environment. Fixture example: salary bank ₹38,800, bills bank ₹7,940, cash ₹1,580, credit card ₹8,450 owed with ₹4,250 due, daily UPI and masked debit linked to the salary bank, one funded UPI wallet in a separate test, a recurring bill, and USD broker cash of $200 with $1,240 in holdings. Before the independently funded UPI scenario, expected cash is ₹48,320, INR estimated net worth is ₹39,870, and the USD broker total is $1,440. Seed a previous month, a failed/partial state where feasible, a private contact, and a shared expense. Keep an untagged legacy wallet fixture for currency fallback.
4. Capture the current Home, account browsing, Add, and Activity views if an Android build is available. Record the comparable Android artifact, architecture and build profile, and cold start. Use the same fixture and device settings for later comparisons.

**Exit check** — The expected balances, current navigation, and available verification environment are recorded. Device evidence can be collected later if unavailable during baseline work.

### Phase 1 — Build the theme and browse shell

1. Define the light and dark role maps in the existing theme module and expose the active palette through the app's theme provider. Start from `constants/theme.ts`, `app/_layout.tsx`, and `app.json`. Wire the Android system appearance if available in the installed SDK and resolve surfaces, text, native status/navigation bars, sheets, and charts through the same theme. Validate foregrounds on the actual surfaces. Replace hard-coded page colors in a slice as it is migrated.
2. Update the shared controls needed for the first flow. Start from `components/ui/Button.tsx`, `Input.tsx`, `WalletPicker.tsx`, `WalletCard.tsx`, `FinanceRow.tsx`, `SettingsPage.tsx`, `OptionSheet.tsx`, and `CustomDialog.tsx`. Provide clear default, selected, focused, pressed, loading, disabled, and error states where relevant. Prefer existing components with new visual roles over competing versions for each screen.
3. Add a first-class Accounts route under the signed-in tabs, for example `app/(tabs)/accounts.tsx`. Render a shared Accounts presentation from the tab and route the old `/settings/accounts` entry to it through the supported linking path. Keep existing account detail and tool routes. Hide Stats and Profile from the visible dock and retain their current hrefs or compatibility routes. Keep the screen keys for Home, Activity, and People stable where practical so state and links continue working.
4. Keep dock controls and the persistent Add action behind the same signed-in shell behavior. Style the detached pill in `FloatingTabBar.tsx`. Give Add a separate layout slot and a single owner on each route. On pushed browse details, use the root stack or a shared browse screen wrapper to render the same action with a detail-specific inset. Resolve overlay, edit, and keyboard states centrally so opening a modal or form does not duplicate Add. Keep tab focus, tab-press events, hardware Back, and deep links working.
5. Compute the dock and button footprint from safe areas, measured width, and text scale. Use that footprint as bottom padding/list inset. Test 320, 360, and 411 dp with normal and enlarged fonts, gesture navigation, and three-button navigation. Check that the action never covers the final row, page-specific footer, or system gesture area.

**Exit check** — The four tabs, separate Add, light and dark palette, and browse-to-detail return paths work with existing data. Compare regular and narrow layouts with screenshots and TalkBack. Verify the dock selection and Add handoff from the [motion specification](#motion-and-interaction-specification).

### Phase 2 — Build Home, Accounts, and account details

#### Home

- In `app/(tabs)/index.tsx`, put the wordmark, inbox, and profile avatar on a compact app bar. Show the pine wallet hero with **Cash in wallets**, amount, currency, and an Accounts link. A small original layered shape may sit on its edge. Maintain separate amount lines for separate currencies. This hero answers the user's first question before they scroll.
- Compute cash from recorded bank, cash, and funded wallet balances. Show cards and investments in Accounts. Reuse the current currency and account snapshot logic. Label incomplete data and show a genuine zero only once the source has loaded.
- Put **Transfer**, **Card dues**, and **Planner** below the hero as relevant, labeled actions. Transfer records money already moved. Card dues should lead to the actual card or statement.
- Order **Coming up** by date across unpaid statements and recurring entries. Show amount, currency, account, and status. Link to the complete statement or planning list. Add a compact **This month** section for income and spending with a Stats link. Recorded transaction and payment entries live in Activity.

#### Accounts

- Bring account list and summary into one destination using the shared presentation from phase 1. Start from `app/settings/accounts/index.tsx`, `app/settings/accounts/overview.tsx`, `store/account-store.ts`, `store/currency.ts`, and `store/finance-accounts.ts`. Current overview logic already handles signed balances and separately loaded holdings and statements, so reuse it as the reference for aggregation.
- Lead with **Estimated net worth** for the selected currency and its components. The calculation includes cash and wallet balances, signed credit balances, broker cash, and recorded holdings valuation. Distinguish a positive card credit from card debt. Keep statement dues separate so they are not deducted twice. Show the explanation or breakdown near the figure. Keep INR, USD, EUR, and GBP separate and label incomplete or manually priced data.
- Default to **All accounts**. Provide quick access to **Banks & wallets**, **Cards**, and **Investments**. Category filters may narrow the visible list without silently changing the headline's scope. If multiple currencies exist, use an explicit currency control for the summary and show codes on the rows. Preserve the app-default fallback for older records awaiting assigned currency and the existing fixed-currency rule for assigned wallets.
- Build one browsable, single-column stack with short color-tinted strips and a trailing amount column. Every row shows a type icon, name, currency, purpose where set, and complete balance. Show banks and funded wallets by purpose where useful. Credit cards have the recorded balance and nearest unpaid statement separately. Investments show broker cash and holdings separately, with the valuation date or price date when available.
- Expose linked debit and UPI methods in **Cards** and under their funding account in detail. Show nickname, type, optional last four, and the relationship, such as **From Salary bank**. The funding balance appears once in account totals. A separately funded UPI wallet has its own row and balance. Keep payment method metadata owner-only and collect only the supported nickname and masked information.
- Put a visible **Add account** entry near the header. Give each account a predictable detail route. In `app/settings/accounts/[id].tsx`, lead with name, type, and balance, followed by actions suited to that type. Banks and wallets open transactions, linked methods, transfers, or reconcile. Cards open statements and repayment. Broker accounts open investments and funding. Keep account editing and removal distinct, with their expected effects shown before confirmation. Retain profile access in the Accounts header.

```text
Accounts                                      + Account
╭──────────────────────────────────────────────────────╮
│ Estimated net worth                        INR ▾    │
│ ₹39,870                                             │
│ Cash ₹48,320               Card debt ₹8,450          │
│ See breakdown ›                                    │
╰──────────────────────────────────────────────────────╯
All accounts        Banks & wallets     Cards    Investments

Salary bank · INR                             ₹38,800
Bills bank · INR                               ₹7,940
Cash · INR                                     ₹1,580

Travel credit card · INR                   ₹8,450 owed
Statement due 8 Jun                            ₹4,250
Everyday debit · •••• 4281       Linked to Salary bank
Daily UPI                       Linked to Salary bank

Broker account · USD                   $200 broker cash
Holdings · USD                  $1,240 estimated value
```

**Exit check** — From Home, the reviewer can find the account hub, compare all balances in one list, distinguish credit debt from the next amount due, and identify which account funds a debit or UPI payment. Compare the hero and the opening account stack to the supplied references in both themes.

### Phase 3 — Build Add, transaction detail, and Activity

1. In `app/transaction/create.tsx`, lead with an **Expense / Income** segmented control and a dominant amount field with currency. Follow with description, **Paid from / Deposit into**, category, and date. Keep the selected account name and currency visible. Show payment method selection beneath its funding account when eligible. Preserve defaults and Quick add presets from `store/settings-store.ts` and `store/quick-transaction-store.ts`. A preset review shows the amount and affected account.
2. Let users pick friends and contacts directly on the expense form. Equal shares show immediately. Use `components/transaction/SplitOptionModal.tsx` for exact amounts. Show total, payer, participants, assigned shares, and what remains, including the user's share. Shared values use the app's supported default currency. If an account of another currency is selected, use the existing validation and explain how to recover.
3. Keep **Save expense** or **Save income** above the keyboard. Keep the draft on failure, announce field errors, and block duplicate submits. Use the existing write path in `store/transaction-store.ts` and the relevant personal, shared, or contact ledger. Show receipt only after a confirmed write. Then open detail with signed amount, currency, date, account, category, and shares. Show the linked method only to the owner. Explain the consequences of an edit or deletion for balances and participants before applying it.
4. In `app/(tabs)/activity.tsx`, keep the search, account and category filters, and rounded month selector in `components/activity/MonthPicker.tsx`. The selected month uses a fully rounded pill with month and year. Round the surrounding presentation and support swipe or tap. Group rows by date with signs, category labels, and aligned amounts. Restore selected month, search, filters, and scroll when returning from detail.
5. Wire the two CSV actions to their actual scope using `store/activity-report.ts` and the existing history reads. The user can export the visible month or matching items across all months. Show the currently applied scope and filters before sharing. Distinguish no matching rows from pending or partial history. Preserve the scope tests in `tests/activity-report.test.mjs`. Keep transfer history reachable from Accounts and settlement records recognizable in Activity.

**Exit check** — From each tab, Add remains reachable while browsing. On a real or simulated keyboard, an expense can be entered from the intended wallet, with or without a linked payment method. The balance changes once, the receipt is clear, and the saved row appears in the correct month. Run narrow-width and large-text checks on the dock, form, picker, and receipt. Interrupt an Add transition and an Activity month change to check that both recover as specified.

### Phase 4 — Finish account operations, Planner, investments, and Stats

| Work | How and what to preserve | Why and acceptance |
| --- | --- | --- |
| Cards and repayments | Use `components/finance/CardStatements.tsx`, `store/finance-accounts.ts`, and the existing account links. Show card balance or credit, statement amount due, due date, and paid/partial/overdue status. Keep new payment and applying an existing payment as distinct actions. | Users can distinguish debt from the next bill. A new repayment creates one transfer, and applying an existing payment updates only the statement allocation. |
| Transfers | Extend `app/settings/accounts/transfers.tsx` using `store/wallet-transfers.ts`. Preview both accounts, date, entered amounts, and currency on both sides. When currencies differ, show each actual amount entered. Keep reversal, linked legs, retry behavior, and per-account reconciliation. | Recording movement between wallets should explain both effects. Income and spending reports exclude both legs. |
| Reconciliation | Use `app/settings/accounts/reconcile.tsx`, `store/reconciliation.ts`, and `store/statement-format.ts`. Explain accepted columns and the current date/amount matching behavior. Choose account, preview possible matches, confirm or undo, and show unresolved rows and partial failures. | Matching identifies recorded entries while leaving ledger amounts as recorded. Each transfer leg reconciles in its own account. |
| Recurring and budgets | Use `app/settings/planner.tsx`, `store/planner.ts`, and `store/planner-dates.ts`. Order recurring items by next date, show weekly/monthly/yearly schedule and source or deposit account, and retain account editing, record, and skip. Ask for the amount in the destination currency when it differs. Show each monthly budget's category, limit, spend, and remainder or overage. | A reminder should lead to an understandable next action. A posted occurrence writes once, skip advances the schedule, and incomplete history stays distinguishable from zero spend. |
| Portfolio | Use `components/finance/Portfolio.tsx`, `store/investments.ts`, and `store/investment-math.ts`. Separate broker cash from holdings. Show symbol, units, cost where present, manual price and date, and estimated value. Show effects for buys, sells, dividends, price changes, and opening holdings. Preserve the opening-holdings CSV preview and existing realized/unrealized calculations. | Users can distinguish deployable cash from investment value. A new manually entered price changes valuation while cash stays as recorded. |
| Stats and category detail | Use `app/(tabs)/stats.tsx`, `app/category/[key].tsx`, `components/charts/PieChart.tsx`, `components/charts/SpendingChart.tsx`, and the existing history queries. Open from Home or Activity. Lead with period, currency, and **Income / Spending**. Use **Categories / Trend** to show the segmented ring and ranked breakdown or the time series with a selected-point label. Use a readable list or table for both. Carry period, currency, and direction into category detail, with amount and share tied to the same denominator. Use the existing chart stack when it supports the interaction. | The chart and the numbers answer the same question. Partial history is labeled, transfers stay out of spending and income, and drills show records within the parent scope. |

**Exit check** — Walk through a card repayment and statement allocation, a manual cross-currency transfer, matching and undo, a recurring posting from Bills, a broker price update, and a Stats-to-category drill. Confirm on-device readability of upcoming and overdue states. Review chart selection with motion enabled and reduced.

### Phase 5 — Finish People, identity, settings, and data

- **People and settlements.** Use `app/(tabs)/friends.tsx`, `app/person/[id].tsx`, and the `app/settle/` routes. Label Friends, private Contacts, and Requests separately. Use **You owe Maya**, **Maya owes you**, or **Settled up**. Keep open items and history separate. In settlement review distinguish request, recorded payment, and confirmed receipt, including the payer, receiver, account, remaining amount, and pending or partial status. Reuse both legacy and verified settlement paths. Offer refund or reversal actions according to the record and backend capability. An older unverified payment gets a real review state.
- **Sign-in and security.** Use `app/(auth)/`, `app/settings/profile.tsx`, `components/auth/`, and `store/auth-store.ts`. Make email/password, reset, and Google entry points clear with build-appropriate availability. Use generic reset delivery text and a path back to sign-in. Keep authenticated Google linking tied to the existing UID so both sign-in paths reach the same records. Preserve the Google-first password setup, session restoration, and profile-setup distinction for genuinely new users.
- **Profile and preferences.** Use the Profile and settings routes and `components/settings/ProfilePreferences.tsx`. Group identity/security, account defaults, quick transactions, categories, currency, Planner, backup, haptics, alerts, and sign-out by purpose. Preserve preference values and the existing route targets. Use readable settings rows with the current value when it helps.
- **Inbox and device alerts.** Use `app/notifications.tsx`, `app/settings/notifications.tsx`, `store/device-notifications.ts`, `store/use-device-notifications.ts`, and `config/backend.ts`. Keep in-app events distinct from scheduled device reminders and background delivery. Explain permissions before requesting them. Show denial recovery and describe the actual build capability. Keep lock-screen copy generic and route expired targets safely.
- **Backup and data.** Use `app/settings/backup.tsx`, `store/backup.ts`, and `store/backup-format.ts`. Distinguish personal JSON backup, JSON restore preview, Activity CSV export, transaction CSV import, and statement reconciliation. Preview records added, skipped, duplicate, or outside scope and show whether a balance will change. Personal restore fills eligible missing records for the same UID, preserves existing wallet balances, and excludes shared splits and settlements. CSV transaction import can create entries and change the selected wallet. Show the destination account and currency before it does.

**Exit check** — Friends and contacts are distinguishable, a user can tell a request from a recorded payment, and UID and data access survive the supported sign-in paths. Backup, notification permissions, and unavailable states are understandable.

Google-first password setup re-authenticates with the connected Google account before adding a password to the current UID. Keep the hosted reset link for forgotten passwords. In the local Firebase Auth emulator, completing a hosted reset removed the linked provider, so include reconnecting Google after a reset in signed-device verification.

## 4. Cross-cutting implementation safeguards

- **One ledger action per user decision.** Bind visible actions to the existing operation and use operation guards, retry behavior, and transaction boundaries already in the stores. Use synthetic checks for double taps and interrupted writes. Correctness includes edit, delete, undo, and reversal where supported.
- **One currency scope per total.** Use `store/currency.ts` and the existing history and account rules. Preserve accurate signs, locale grouping, and decimal precision. Show cached, partial, and missing inputs explicitly. Use stable IDs for lists and filters.
- **Understandable data states.** Prepare first-load, genuine empty, no-matches, cached/refreshing, partial, unavailable, invalid, saving, success, and recoverable error states. Keep a user's draft through recoverable failure and expose a meaningful recovery action. Give dialogs an obvious safe exit and restore focus on dismissal.
- **Responsible UI details.** Use original Budgett expression, live text for money, and readable values for every chart. Restrict financial examples in screenshots and prototypes to synthetic fixtures. Keep private method metadata and credentials out of shared surfaces, logs, and sample content.
- **Scope and compatibility.** Keep route compatibility, signed Android package identity, OAuth configuration, persisted UIDs, backup schema compatibility, Firebase Rules, and existing billing-dependent capabilities. Treat any necessary data-contract, index, rules, or backend change as a separate implementation decision with a test and a reason. The UI rebuild itself calls for screen, theme, and navigation work.
- **Performance and app size.** Reuse the font and icons already bundled and favor component shapes over heavy media. Inspect asset and dependency changes when measuring the Android build. Keep large history and account lists scrollable and efficient. Measure release-profile artifact size, Play download, installed size, cold start, and list responsiveness separately.

## 5. Financial regression checks

Use the synthetic fixture from phase 0. Reset or account for previous writes between cases. Compare both the displayed result and the ledger before and after each affected operation.

| Scenario | Pass condition |
| --- | --- |
| Salary and linked grocery purchase | Salary posts once. A ₹450 purchase via linked UPI changes the salary wallet from ₹38,800 to ₹38,350, with the correct category, currency, and one private method label. A debit method follows the same funding rule. A separately funded UPI wallet remains independent. |
| Credit card purchase, statement, and repayment | A purchase counts once as spending. From the fixture, a ₹2,000 statement repayment takes card debt from ₹8,450 to ₹6,450 and statement due from ₹4,250 to ₹2,250. The paying account is debited once. Applying an existing payment affects allocation only. |
| Transfer and reconciliation | Cross-currency transfer preserves both recorded currency amounts. The legs stay out of spending and income. Matching, undoing a match, and reopening the account keep balances and leg-specific state consistent. |
| Recurring and budgets | Record one due occurrence from the selected Bills account, then retry safely. Skip advances the schedule. Verify month boundaries, an unavailable account, and category progress in the selected currency. |
| Portfolio | Opening holdings, funding, buy, sell, and dividend use their existing ledger paths. A manually entered price changes the valuation of holdings with cash unchanged. INR and USD remain separate all the way to the summary. |
| Contact, split, and settlement | Equal and exact shares add to the original total with correct rounding. A request produces no debit. Partial or full payment posts once, marks the correct receipt state, and respects legacy versus verified behavior. |
| History and CSV | Find a saved record under the same period, account, search, and filters after returning from detail. Visible-month export matches that month. Complete-history export applies the stated filters. |
| Backup and restore | An eligible missing record restores for the same UID, skips duplicates, and preserves existing balances. Validate a legacy backup and a card with no recorded limit. Transaction CSV import shows destination and duplicate preview before any write. |
| Auth and alerts | Existing email/password and linked Google access recover the same UID and records. Reset copy stays generic. Verify permission denial, reminder taps, unavailable delivery, and missing notification targets. |

## 6. Visual and usability review

1. Review the same fixture on warm light and dark screens. Start with **Home → Accounts → account detail**, then **Add → transaction detail → Activity**, then **Stats → category detail**. Compare the screens with the reference principles in section 1.
2. Use small and typical Android display widths, including 320, 360, and 411 dp where feasible. Check enlarged font and display sizes, large currency figures, long account names, and a mixed-currency portfolio. Check tab labels, the fallback Add location, keyboard coverage, safe areas, and the last reachable row.
3. Verify TalkBack names, roles, selection, focus return, error announcements, and chart text equivalents. Check readable control targets, normal and reduced motion, and back navigation through tabs, forms, and sheets.
4. Give a tester concrete tasks. Ask them to find the card's next amount due, see which account funds an everyday debit method, log a UPI grocery purchase, find it again in the selected month, and show a share of that month's spending. Observe missed controls and misunderstood balances. Revise labels or placement when the same confusion recurs.
5. Record screenshots or video around the decision being reviewed. Use synthetic records. List any view or behavior that still needs installed Android evidence.

## 7. Verification and release

For implementation changes, run the repository checks and inspect each result. An Android JS bundle export checks bundling and assets. Native sign-in, notifications, launcher icons, system appearance, keyboard behavior, and TalkBack need an installed Android build.

```sh
npx tsc --noEmit
npm run lint
node --test tests/*.test.mjs
npx expo export --platform android --output-dir /tmp/budgett-redesign-export
```

The current suites cover Activity report scope, backup/Planner formatting, ledger math, and investments. Add a focused regression test when a changed behavior needs coverage. Use local Auth and Firestore emulators, an isolated demo project, synthetic UIDs and records, and the current rules for integration checks. Use a signed test environment for actual Google sign-in and device delivery. Avoid recording financial or credential values in diagnostic output.

| Build target | Existing command | What to check |
| --- | --- | --- |
| Direct install on an ARM64 Android phone | `npm run build:android:apk` | Device UI, runtime config, upgrade over a prior signed build, and comparable ARM64 APK size |
| Direct install on a compatible emulator or a device needing another architecture | `npx eas-cli@28.5.0 build --platform android --profile preview` | Universal APK behavior and packaging coverage |
| Google Play internal or release testing | `npm run build:android` | AAB, build number, Play test delivery, and Play-reported download size |

For signed verification, confirm the build profile's Firebase environment and the OAuth registration for its signing certificate. Verify `com.budgett.app`, correct launcher icons for standard/adaptive/themed modes where supported, and the yellow-and-red splash on fresh install and upgrade. Use the same profile and architecture when comparing files, and report JS bundle, APK, Play download, and installed size as separate measurements. Use the existing release scope for any necessary Firebase index, Rules, Functions, billing, or distribution changes. [Project README](README.md), [EAS build profiles](https://docs.expo.dev/build/eas-json/)

A slice is complete when its normal entry point works, the affected financial and identity checks pass, and error and recovery paths are usable. State what was exercised with fixtures, what was observed on Android, and what remains unverified.

### Phase 6 release evidence

| Check | Result |
| --- | --- |
| Signed Android installer | Budgett 2.1.0, build 3, `com.budgett.app`. The `preview-arm64` APK contains arm64-v8a and uses the same verified Android signing certificate as build 2. [Expo build 3](https://expo.dev/accounts/ishanchitkarsh/projects/budgett/builds/65c58bfe-a003-4e9f-8d4c-684589d33f52) |
| Comparable installer size | Build 3 is 29.30 MB (27.94 MiB), up 0.23 MB from the 29.07 MB build 2. Native libraries account for 18.03 MB of both installers. The Hermes bundle occupies 4.89 MB inside build 3. |
| Launcher and splash | The signed APK contains the red B on yellow in standard, round and adaptive launcher resources and in both splash appearances. Android launchers can tint themed icons according to system settings. [Adaptive icons](https://developer.android.com/develop/ui/compose/system/icon_design_adaptive) |
| Firebase and Google | The preview environment selects the Android app’s Firebase project. Firebase now lists the APK’s release certificate. The packaged Web OAuth client matches the refreshed Android config. Use the signed APK to exercise the native account picker and confirm both sign-in methods reach the same UID. [Firebase Android Google sign-in](https://firebase.google.com/docs/auth/android/google-signin) |
| Notifications | The APK declares Android’s notification permission and includes scheduled reminders. The preview environment has background push for shared activity disabled. |
| Local checks | TypeScript, lint, the seven test suites, synthetic Auth and Firestore checks, Android prebuild, and the signed EAS build passed. |

Device verification is pending. Install build 3 over build 2 to check upgrade behavior, and use a separate test device or profile for a fresh install. Follow the visual and usability review in section 6 with synthetic records. Exercise the native Google picker, password-reset email, notification permission denial and recovery, and a due-date reminder while Budgett is closed. Measure installed storage and cold start from the installed app. Play download size requires a Play test release.

Build 3 used Expo SDK 54. The SDK 58 source passed Expo Doctor, Android prebuild and bundle export, and a browser test against local Firebase emulators. The browser test covered sign-in, tab navigation, account details, account-scoped Activity, and saving an expense. Use an SDK 58 Android build to collect new signed-device evidence before distributing the upgrade. The redesign plan ends with Phase 6.
