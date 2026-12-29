# Budgett UI restoration plan

Use commit `6ccd80bbd1db921e6413ec34673b6e2a4252644d` for visual and interaction references. Use the supplied screenshot for the Accounts hierarchy and expanded-card behavior. Keep the current routes, ledger writes, split calculations, complete-history queries, and currency handling when restoring the presentation.

## Keyboard and transaction forms

- [x] Give shared sheets a scroll area sized from the visible window and keyboard. Keep the title and primary action available while the body scrolls. Check Add contact, Recurring entries, date entry, and sheets that share the same layout.
- [x] Restore the old Add contact hero, connected icon fields, and large pill action. Keep optional phone and email, submission feedback, and entered values when a save fails.
- [x] Restore New Transaction’s centered heading, connected type and amount surfaces, account selector, category grid, notes, inline people, and large save action. Keep account, payment method, split and currency logic. Add a Date row with a neighboring Now button that restores the current transaction time.

## Home and navigation

- [x] Restore the My Wallets card carousel and Add Wallet tile from the reference commit. Open Accounts from the section header and keep account detail reachable from each preview.
- [x] Give This month large, connected expense and income tiles. Keep separate totals for each currency and keep Recent payments off Home.
- [x] Restore the floating pill with Home, People, Activity, Stats, and Budgets. Keep Profile available from the avatar. Only the current tab displays its larger label. Bring back the spring expansion and press feedback, preserve reduced-motion support, and keep Add transaction outside the pill.

## Accounts and appearance

- [x] Build a single stack of colored wallet cards with one expanded at a time. Open with the total expanded, show balance and relevant metadata on expansion, and provide explicit detail and management actions. Keep credit, investments, linked methods, and transfers reachable.
- [x] Restore icon selection in account creation and editing, with a visible selected state and a sensible default for each account type.
- [x] Add system, light, dark grey, and AMOLED black appearance choices in Settings. Default to dark grey. Save the choice on the device and apply it to the shared screen background, sheets, and navigation.

## Activity, Stats, and Profile

- [x] Restore the centered month carousel, soft filled selection, current-month dot, and connected summary. Keep the current month navigation and full history behavior.
- [x] Reuse attached segment shapes in Activity quick filters and equivalent controls. Use large outer corners, small shared seams, and contained press states.
- [x] Rebuild Stats around the former large net total, connected income and expense tiles, graph with category icons, and grouped category breakdown. Keep custom date ranges, currency selection, and historical reporting.
- [x] Restore Profile’s tinted identity panel and grouped settings cards. Keep all existing profile and settings destinations.

## Verification

- [x] Run lint, TypeScript, automated tests, and the Android bundle export.
- [x] Exercise navigation, expanding account cards, appearance selection, connected filters, Stats chart icons, and the transaction date and split controls with fixture data.
- [x] Check focused fields and save actions in the recurring and contact forms at a small viewport.
- [x] Verify that Activity centers the current month with older months loaded, and that Stats and Settlements filter labels are centered.
- [ ] Confirm keyboard behavior on an Android device with the native keyboard open.


## Dashboard and scrolling update

- Keep Planner for scheduled bills and income. Open monthly category limits and spending from the dedicated Budgets tab.
- Calculate the daily allowance from the remaining budget and the remaining calendar days, including today. Include spending outside budgeted categories in the overall total.
- Let content scroll beneath the translucent navigation and headers while reserving space for the first and last rows.
