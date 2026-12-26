# Budgett Android implementation plan

Source of scope and acceptance criteria — [spec.md](spec.md). Work proceeds one phase at a time. Finish and report each phase before starting the next. Keep the Expo app unchanged. No production data changes or deployment are included in development.

## Phase 1 — Android foundation and design shell

- Create a standalone Gradle Kotlin DSL Android application with a wrapper, pinned dependency versions, a native launch theme and a single Compose activity.
- Establish the Minimal premium finance dark palette, typography, spacing and reusable surfaces. Use system fonts and lightweight vector icons.
- Add typed tab destinations and a navigation host for Home, People, Activity, Stats and Profile. Provide clear placeholder states and an Add entry destination.
- Establish the initial package layout, release optimization settings and basic JVM tests.
- Verify Gradle configuration, unit tests and a debug build where the Android SDK and dependency access are available. Record any environment blockers.
- Exit criteria — app launches to the shell, tabs and back navigation work, no real user data is displayed or modified, and checks are recorded.

## Phase 2 — Session and data foundation

- Add Firebase Android Auth, Firestore and Storage adapters, repositories and session state. Configure a test Firebase project using supplied platform configuration.
- Implement Welcome, Sign In, Sign Up, password reset and Profile Setup. Handle restore, missing profile, offline and retry states.
- Add document mappers, money/date types and local preference storage. Verify existing document fixtures and session cleanup.
- Exit criteria — session flows and legacy mapping tests pass against a test environment.

## Phase 3 — Accounts and personal transactions

- Implement account list, add/edit/default/delete behavior and account selection.
- Implement transaction creation, detail, editing, deletion and account balance effects with repeatable operation handling.
- Connect Home to bounded recent data, account balances and monthly summaries. Add quick templates and default selection.
- Exit criteria — personal financial regression fixtures pass and cached Home remains usable.

## Phase 4 — Activity and statistics

- Implement virtualized history, cursor pagination, month picker, search, filters and CSV export.
- Implement statistics ranges, income/expense breakdown, Canvas charts, history and category details.
- Verify complete-range totals and stable pagination with large fixtures.
- Exit criteria — all filters, exports and totals match test expectations.

## Phase 5 — People and shared expenses

- Implement friend discovery, requests, contacts and person details.
- Add equal/exact expense splitting, linked shared/contact records and balance transitions.
- Implement entry editing, selection, history, restore and deletion with compatibility tests.
- Exit criteria — two test users and local contacts produce consistent balances and linked records.

## Phase 6 — Settlements and notifications

- Resolve the specification's settlement and expiry decisions before enabling affected writes.
- Implement request/payment flows, pending/history, confirmation and rejection.
- Implement local notification inbox, unread counts, search, archive and preferences.
- Exit criteria — repeated actions and interrupted operations do not duplicate balance effects.

## Phase 7 — Profile, preferences and polish

- Complete profile editing, photo selection/upload, password change, categories, templates, currency and haptics.
- Complete local preference import if replacing the existing app. Test interrupted upgrades.
- Review every screen against the design tokens, accessibility and large-screen behavior.
- Exit criteria — all in-scope settings and interactions in the specification are covered.

## Phase 8 — Performance and release readiness

- Run full regression, offline/reconnect, device and accessibility checks.
- Measure release APK/AAB size, device download estimate, startup median/p90 and scrolling performance.
- Resolve measured issues, document remaining limitations and prepare release artifacts.
- Exit criteria — specification definition of done is met. Publication requires separate approval.

## Progress

- Phase 1 — implementation complete; device/build verification pending Android SDK.
- Phase 2 — implementation in place; build and test-project verification pending.
- Phase 3 — implementation in place; domain checks passed, Android and Firebase verification pending.
- Phase 4 — implementation in place; standalone domain fixtures passed, Android and Firebase verification pending.
- Phase 5 — implementation in place; standalone domain fixtures passed, Android and Firebase verification pending.
- Phase 6 — implementation in place; standalone domain fixtures passed, Android and Firebase verification pending.
- Phase 7 — implementation in place; standalone catalog and regression fixtures passed, Android and Firebase verification pending.
- Phase 8 — code-side preparation and macOS guide complete. Build, device measurements and release verification remain pending.

## Working rules

- Use test data while developing financial flows. Document unresolved behavior before implementing writes.
- Keep cloud document compatibility and local data preservation explicit.
- Record validation commands and results at each phase boundary.

### Phase 1 validation record

- Gradle wrapper 9.1.0 starts successfully using the installed Java 25.
- Gradle resolves the Android and Compose plugins, evaluates both projects, and recognizes the test and debug build tasks. The final configuration passes `./gradlew help --offline`.
- Android XML and the version catalog parse successfully.
- The combined test/build command stops before compilation because this environment has no Android SDK location. Unit tests and APK assembly have not run.
- Install SDK Platform 36 and Build Tools 36, configure `ANDROID_HOME` or Android Studio's SDK location, then run `./gradlew :app:testDebugUnitTest :app:assembleDebug`. Launch on a device to verify tab navigation, back behavior and system insets.
- Debug and release now share `com.budgett.app`, matching the existing app. Different signing keys prevent one variant from updating the other. Confirm the production version code against the existing Play listing before release.

### Phase 2 implementation and validation record

- Added native session and profile repositories, session state and Welcome, sign-in, sign-up, reset and profile setup screens. Sign-out clears the in-memory session view.
- Added legacy document mappers, minor-unit money and date types, bounded ledger read primitives, an avatar storage adapter and local DataStore preferences.
- Added JVM fixtures for mapping, validation and session transitions. Profile absence is confirmed by a server read when the cache cannot establish it.
- Updated Gradle configuration passed `./gradlew help --offline`. Test and debug assembly stopped because the Android SDK is not installed or configured. The Kotlin sources and tests have not been compiled or executed in this environment.
- No test Firebase Android configuration was supplied. Connected session, offline and legacy-data checks remain pending. Add a test-project configuration for `com.budgett.app.debug` and run the README checks before marking the phase verified.
- No production configuration, data migration, deployment or Phase 3 work was performed.

### Phase 3 implementation and validation record

- Added account management, account default and local preference selection, signed opening balances, and deletion checks for zero balance and historical references.
- Added personal transaction creation, detail lookup, editing, account moves and deletion. Firestore transactions update balances with the ledger record. Stable draft IDs and edit operation IDs support retries during the same saved screen state.
- Connected Home to account and recent-transaction listeners, with day grouping, category symbols, monthly summaries and a local summary cache. Monthly totals are read in pages from the server and labeled when restored from cache.
- Added quick transaction templates, usage tracking, custom category creation and default selection using local storage.
- Existing split or linked transactions are protected from edits/deletion until Phase 5. New split creation belongs to Phase 5. Activity, statistics and settlements remain in their scheduled phases.
- Compiled the two pure Kotlin domain files with the Kotlin compiler bundled with Gradle. Seven standalone balance, date and validation checks passed. Added JUnit regression fixtures for the same domain behavior.
- Full Android compilation, JUnit execution and device testing remain unverified because the Android SDK is unavailable. Firebase integration also requires a test project and indexes.
- [Phase 3 index definitions](firestore.phase3.indexes.json) cover the new date-ordered queries. Merge these with the existing index definitions for a test project and verify them there before connected testing. Nothing was deployed.

#### Phase 3 integration checks still required

1. Create a 1,000 balance account, spend 120, edit to 150, then delete. Expect balances 880, 850 and 1,000.
2. Move a transaction between accounts and verify the old effect is reversed and the new effect applied once.
3. Retry an interrupted create or edit from the same draft. Confirm no duplicate balance effect. Test stale edits and concurrent account changes.
4. Check default selection, account deletion with history, and deletion of a zero-balance unused account.
5. Verify cached Home and monthly totals offline, then reconnect. Check month boundaries in the device time zone.
6. Check legacy documents, split-record restrictions, quick template usage and mixed React/Kotlin clients. Older clients do not update the new revision fields, so cross-version concurrency remains an integration risk.
7. Test index availability, network timeouts and process termination. A fresh launch after lost saved state does not recover an unfinished operation ID automatically.

### Phase 4 implementation and validation record

- Added Activity with month navigation, search, type and advanced filters, calendar date selection, grouped virtualized rows, and CSV save/share.
- Added cursor-based merging of creator, participant and settlement streams. Creator/participant duplicates are skipped. Shared rows show the participant share when available; personal totals and statistics count the current user's own cash flow only. Settlement records are excluded from income/expense totals.
- Added Stats with shared range selection, custom dates, current and monthly history views, a Canvas donut and monthly bars, category detail and transaction navigation.
- Range reads continue through all pages. Partial results are labeled during loading or failure. A 100,000-row limit stops oversized ranges with an error. Full-range reads may incur substantial Firestore reads.
- Added [ledger index definitions](firestore.ledger.indexes.json). Merge with existing definitions in a test project before testing. No indexes were deployed.
- The Android build now reads the provided local `env.local` or exported Firebase variables without printing values. The supplied app ID is a Web app ID. A registered Android app configuration is still needed for reliable device verification. Local configuration is excluded from Git.
- Gradle configuration passed `help --offline`. The Android test/build command stopped because the Android SDK location is missing. Android compilation, device behavior, Firebase queries and index availability remain unverified.
- Compiled the pure Kotlin domain files and ran ten standalone finance/history fixture checks using local assertion equivalents. These include a 12,000-row merge, date boundaries, filtering and CSV escaping. The Android JUnit task itself did not run.

#### Phase 4 integration checks still required

1. Build and run with SDK Platform 36 and a registered Android test configuration.
2. Verify creator/participant duplicates, equal timestamps, page boundaries and settlements against test documents.
3. Compare filtered CSV rows and totals with the displayed month, including quotes, newlines, custom categories and cancellation.
4. Verify all ranges, daylight-saving boundaries, category navigation, offline failures and large histories.
5. Confirm legacy date fields use ISO strings for indexed range queries. Documents with missing or differently typed date fields are excluded and need separate reconciliation.
6. Measure read costs for large ranges before release. Activity currently scans the selected month in the background for complete totals and filtering.

### Phase 5 implementation and validation record

- Added People tabs, debounced username discovery, friend requests, contact forms, typed selection and confirmed removal.
- Added person details with paginated active/history entries, contact entries and contact settlement, shared approval, editing, settle/restore and eligible deletion.
- Added equal/exact expense splits, linked friend/contact records and atomic balance changes. Individual linked shares can be edited within the original expense total. Parent title, note and category changes propagate to linked records.
- Parent deletion requires restored linked entries. Linked contacts and friendships cannot be removed while links remain. Legacy settled settlement logs are read-only here. New contact payments create an active offsetting entry, allowing matching entries to be settled together without applying the balance change twice.
- Shared expiry is recorded using the existing 15-day fields. Automatic expiry and the friend settlement flow remain Phase 6 decisions. No scheduled backend was deployed.
- Added [People and ledger index definitions](firestore.people.indexes.json). Merge with existing definitions in a test project before connected testing. No deployment was performed.
- Four standalone Kotlin People/split fixture checks passed using local assertion equivalents. The Android build and JUnit tasks remain unverified because the SDK is unavailable. Firebase integration is deferred as requested.
- Linked-record discovery occurs before the transaction. Older clients do not share the new operation IDs or revision checks, so cross-version concurrent changes require testing. Legacy records without the expected link or participant fields may need reconciliation.

#### Phase 5 integration checks still required

1. Send, accept and reject requests from two test users, including simultaneous requests and existing friendships.
2. Create equal and exact splits with friends and contacts. Verify account cash flow, payer remainder and both friendship balances.
3. Edit a linked share and parent metadata. Repeat after an interrupted response and verify no duplicate balance change.
4. Settle and restore linked entries, then delete the parent. Confirm settled links prevent deletion until restored.
5. Test contact entry edits, partial contact settlements, bulk actions, pagination, offline failures and removal guards.
6. Check the latest 75 entries for live history updates. Older entries can be refreshed manually.
7. Verify indexes and mixed React/Kotlin client behavior with representative legacy documents.


### Phase 6 implementation and validation record

- Added friend payment requests, account-funded payments, partial payments, pending/history lists and confirmation/rejection. Requests leave balances unchanged. Recording a payment adjusts both friendship balances and the payer account in one transaction. Confirmation changes status only. Rejection reverses the payment once and restores any associated request remainder.
- Added operation IDs for retrying a form submission. Financial validation is repeated inside the Firestore transaction. See [Phase 6 decisions](phase6-decisions.md) for the transition and expiry policy.
- Added a local, per-user inbox with unread counts, search, transaction/settlement filters, read all, archive and delete. Recent incoming friend requests, shared expenses and settlement records are observed while signed in. The master notification setting stops new ingestion when disabled. The inbox retains up to 300 items per user and observes the latest 100 records per query. No push delivery or background scheduling is provided.
- Expired inbox entries are archived and excluded from unread counts. Payment requests expire after 15 days using device time. Pending payments and shared approvals remain manually reviewable. No automatic financial changes occur on expiry.
- Added [Phase 6 index definitions](firestore.phase6.indexes.json). Merge with the test project's indexes before connected verification. No indexes or backend services were deployed.
- Five standalone Kotlin domain fixture checks passed using local assertion equivalents. A source syntax scan found no parser errors. Full Android compilation and JUnit execution remain unverified because the Android SDK is unavailable. Firebase integration remains deferred.
- Rejecting a payment requires the recipient to update the payer's account in a transaction. Verify Firestore security rules support this narrowly authorized transition without allowing arbitrary cross-user balance writes. A trusted backend may be necessary. Test existing records without users, account or expiry fields before release.

#### Phase 6 integration checks still required

1. Request 100 from a friend who owes 100. Verify no balance change. Pay 40 from an account and verify the request has 60 remaining, both friendship balances move by 40 and the account decreases by 40.
2. Confirm the payment and verify no additional money moves. Reject a separate pending payment and verify both balances and the original account are restored once.
3. Exercise full payments, concurrent partial payments, changed balance direction, expired requests, cancellation, retries and interrupted responses.
4. Check authorization with two test users, including attempted actions by unrelated users and cross-user rejection. Test legacy records and mixed React/Kotlin clients.
5. Verify inbox deduplication, status updates, read counts, search, archive, deletion, user switching, expiry and the notification toggle. Verify missing targets and offline behavior.
6. Verify index availability and measure startup listener cost on a device. Build and run the Android test suite when SDK Platform 36 and Android Firebase configuration are available.


### Phase 7 implementation and validation record

- Added a consolidated Profile with avatar, identity, server-side counts, account management, defaults, categories, quick transactions, notification settings, password change and sign-out confirmation.
- Added display name and username editing with debounced availability checks and transactional username reservation. Photo selection uses Android's picker, sampled decoding, rotation, square cropping and JPEG upload. Versioned images are stored in the existing avatar directory so a failed profile update does not overwrite the previous image.
- Added password reauthentication, matching validation and field clearing after success.
- Added per-user defaults, currency formatting, optional navigation haptics, category editing with icons and colors, and archive instead of deletion. Archived category labels remain available in history. Added quick template management, usage and last-used tracking, and a Home picker that opens a prefilled confirmation form.
- Added document-picker backup export/import for local settings, categories, templates and inbox. See [local data migration](local-data-migration.md). Original AsyncStorage extraction requires an authorized original-app export. Import is repeatable and preserves existing destination records.
- Updated Home with a notification bell and unread description, added category glyph colors, and constrained content width on large screens. Screen-reader, text scaling and tablet behavior still require device verification.
- Two standalone catalog fixture checks and nineteen existing finance, history, people and settlement checks passed. Source syntax scanning found no parser errors. Android compilation and JUnit execution remain unverified. The Gradle attempt stopped while initializing its file-lock service because no usable wildcard IP was available. Earlier attempts also lacked the Android SDK. Firebase and device verification remain deferred.
- Avatar storage rules must permit versioned files under the user's avatar directory. Failed or interrupted profile saves can leave an unused uploaded image. Review storage cleanup and rules in the test project before release. No deployment was performed.

#### Phase 7 integration checks still required

1. Edit profile name and username, including simultaneous attempts to claim the same username. Test photo cancellation, rotated images, upload failure and password reauthentication.
2. Verify counts against full Firestore collections and show the retry state offline.
3. Change currency, haptics, notification preferences and defaults. Remove a selected account or archive a category and verify fallback behavior.
4. Create, edit, archive and reuse categories. Create, edit, run and delete templates. Verify usage increases only after a saved transaction.
5. Export and reimport local data, including original Zustand values. Interrupt an import, retry it, switch users and verify isolation.
6. Check TalkBack labels, large text, keyboard navigation, small screens and tablets. Review all screens on real devices during Phase 8.


### Phase 8 release preparation

- Deferred auxiliary inbox listeners until after the first signed-in frame and started settlement listeners only while the inbox or a settlement screen needs them. Coalesced monthly summary refreshes and moved monthly reads and summation off the main thread.
- Kept release minification and resource shrinking enabled. Added shell profiling for release testing and optional local signing via environment variables. Added [release_report.py](tools/release_report.py) for artifact breakdown and repeated activity launch timing.
- Fixed local Firebase configuration discovery and added variant-specific JSON support. See the complete [macOS build guide](MAC_BUILD_GUIDE.md) for setup, signing, Firebase, measurements and troubleshooting.
- Validated Python syntax, Android XML, index JSON and the artifact report against a synthetic ZIP. The report has not been run against a real APK or device.
- The local Gradle test/build attempt failed before project configuration because the environment could not determine a usable wildcard IP. Earlier attempts also lacked the Android SDK. No APK or AAB was produced. Android compilation, lint, JUnit, device startup, scrolling and size measurements remain unverified.
- The repository's Firestore account rules block a recipient from reading or updating the payer's account when rejecting a payment. A trusted backend or a safely redesigned transition is required. Verify all authorization with test users before release. Avatar storage rules must allow versioned files. No Firebase deployment or publication was performed.

#### Release gates

1. Follow the macOS guide and obtain passing unit tests, lint, debug APK and optimized signed release builds.
2. Verify Firebase configuration, indexes, security rules and cross-user settlement behavior in a separate test project.
3. Measure actual Play/device download size and release startup median/p90 on a representative device. Check usable Home separately from activity launch time.
4. Exercise scrolling, offline/reconnect, financial transitions, backup import, accessibility and large screens on devices.
5. Resolve failures and verify application ID, signing ownership and version code before any separately authorized publication.
