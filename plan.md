# Budgett Implementation Plan

This document outlines a step‑by‑step, feature‑by‑feature plan to build Budgett using Expo (React Native), TypeScript, expo‑router, and Firebase (Auth, Firestore, Functions, FCM). It is **process and architecture only**—no code.

---

## 0. Foundations & Project Setup [x]

**Goals:** Establish a stable, scalable base so later features are easy to add.

- **0.1. Repository & Tooling**

  - Confirm the app is created via Expo with TypeScript template.
  - Ensure `expo-router` is configured and working with basic tabs and stack navigation.
  - Set up linting and formatting:
    - Finalize ESLint config for React Native and TypeScript.
    - Configure Prettier or equivalent (if desired) and ensure it does not conflict with ESLint.
  - Set up basic CI (optional at this stage): run type‑check and lint on push.

- **0.2. Environment & Secrets Management**

  - Create development and (optionally) staging Firebase projects.
  - Enable Authentication, Firestore, and Cloud Functions in Firebase console.
  - Decide how to store Firebase config in the app (e.g., env files, Expo config):
    - Separate configs per environment (dev / staging / prod).
    - Document how to switch environments.
  - Establish a policy for secrets:
    - Never commit private keys/service accounts.
    - Store only safe client config inside the app.

- **0.3. Design System & Theming**

  - Choose UI library (Tamagui, NativeBase, or React Native Paper) and lock it in.
  - Define a color palette and typography scale that supports both light and dark mode.
  - Implement a theme abstraction layer using existing hooks (`use-theme-color`, etc.):
    - App‑wide theme context (or integration with selected UI library’s theme provider).
    - Ensure components in `components/themed-*` are the canonical way to use colors.
  - Confirm auto‑dark mode behavior:
    - Respect system theme.
    - Provide a manual override toggle (optional, can be a later enhancement).

  **Material 3 Expressive (M3E) Design Decisions** [x]

  The app follows M3E design language with these established patterns:

  - **Color system:** Violet-seeded dark tonal palette (`#6750A4`). Constant neutral surfaces with colored text/icons for state. See `constants/theme.ts` for full palette.
  - **Shape system:** Big friendly corners (`Shape.xxl` = 32px, `Shape.lg` = 24px). Connected groups with 3px gaps, inner seams at `Shape.xs` (8px). Helpers: `groupedCorners()`, `groupedCornersH()`, `groupPositionFor()`.
  - **Typography:** Emphasized type scale with bold display fonts, negative letter-spacing. Field labels use `titleSmall` with `fontWeight: 600` for prominence.
  - **Motion:** Springy entrance animations via `FadeInDown.springify()`. Four spring presets: fast, default, slow, bouncy.
  - **Component patterns:**
    - Chips: Filter (tonal fill), Input (container + border ring), Assist (outline + dot)
    - Selection bar: M3E contextual top bar with tonal action pills (Edit/Settle/Delete)
    - Connected groups: Hero blocks, menu lists, action button rows
    - Month picker: Full-round pill with primary container fill + border ring
    - Cards/lists: Connected group pattern with `Group.gap` spacing
  - **Full design guidelines documented in `CONTEXT.md`.**

- **0.4. Navigation Structure**
  - Define high‑level navigation map in `expo-router`:
    - Onboarding/Auth stack.
    - Main tab navigator (Dashboard, Explore/Friends, Activity/Profile, Settings).
    - Modal routes (e.g., Create Transaction, Settle Up, Transaction Detail, Friend Profile).
  - Document initial route and transitions between onboarding and main app.

---

## 1. Authentication & Onboarding (Module 1) [x]

**Goal:** Allow users to sign up, log in, and set up their profile with unique username.

- **1.1. Auth Flows (Email/Password & Social later)**

  - Define screens:
    - Welcome / Landing (Choose Log In or Sign Up).
    - Sign Up (email, password, confirm password).
    - Log In (email, password).
    - Forgot Password (optional, can be added later).
  - Design UX flows:
    - Clear validation messages for email/password errors.
    - Loading indicators during network operations.
    - Error handling for common Firebase auth errors (email in use, wrong password, etc.).
  - Decide which social providers to support (e.g., Google, Apple) for future phase; document but defer implementation until core is stable.

- **1.2. User Profile Setup**

  - Define required user profile fields:
    - Unique username (critical for search).
    - Display name.
    - Avatar URL (optional to start; can support initials/fallback avatar first).
  - UX flow after account creation:
    - Right after sign up, redirect to Profile Setup screen.
    - Block access to main app until username is set.
  - Firestore `users` collection behavior:
    - When a new account is created, create a `users` document:
      - Store UID, username, email, avatar URL, and `stats` with `total_owed_to_me` and `total_i_owe` initialized to zero.
    - Ensure username uniqueness:
      - Decide on mechanism (e.g., a separate `usernames` document/index or Firestore transaction that checks existing usernames).
  - Avatar handling:
    - Start with simple avatar logic (initials + color).
    - Plan for image upload (future enhancement) using Firebase Storage or another solution.

- **1.3. Auth State & Session Management**

  - Define global auth state management strategy (Context or Zustand):
    - Auth store that holds current user, loading state, and error.
    - Persistent login across app restarts.
  - Navigation integration:
    - Gate main app routes behind auth.
    - Show intermediate loading screen while restoring auth state from Firebase.

- **1.4. Basic Security & Validation**
  - Document password requirements and validation rules.
  - Decide how to handle email verification (optional or mandatory):
    - If mandatory, define UX for unverified accounts.

---

## 2. Friend Discovery & Social Graph (Module 1 continued) [x]

**Goal:** Allow users to find friends via exact username, send requests, and accept/reject them.

- **2.1. Friends Data Model**

  - Use `friends` collection with documents following `uidA_uidB` format, sorted alphabetically.
  - Fields:
    - `users`: array of two UIDs.
    - `status`: `pending` or `accepted`.
    - `created_at`: timestamp.
  - Document state transitions:
    - `pending` (created by requester).
    - `accepted` (after receiver approves).
    - (Optional later) `blocked` or `removed`.

- **2.2. Username Search**

  - Design search UX:
    - Search input with placeholder explaining “Search by exact username”.
    - Show debounced results below.
  - Performance and cost considerations:
    - Implement a 300ms debounce before querying Firestore.
    - Limit results to a small number per search.

- **2.3. Friend Requests Flow**

  - Outbound request:
    - From user profile or search result, allow sending a friend request.
    - Create `friends` document with `status = pending`.
    - Prevent duplicates and handle cases where a reverse request already exists.
  - Inbound request:
    - Provide a “Requests” section in Friends/Explore tab.
    - For each request, allow Accept or Reject.
    - On Accept:
      - Update `friends` document status to `accepted`.
    - On Reject:
      - Decide whether to delete document or store a `rejected` status.
  - Display state:
    - Show accepted friends list.
    - Indicate pending outgoing and incoming requests.

- **2.4. Validation & Security Rules (Friends)**
  - Security rules outline:
    - Only the two users included in `users` array can read that `friends` document.
    - Only the requester can create a new `friends` document.
    - Only the receiver can transition `status` from `pending` to `accepted` (or `rejected`).
  - Document how rules will ensure integrity of `users` array and `status` transitions.

---

## 3. Dashboard (Module 2) [x]

**Goal:** Create a home screen with an overview of finances.

- **3.1. Net Balance Card**

  - Source of truth:
    - The `stats` field on the `users` document (`total_owed_to_me`, `total_i_owe`).
    - These values will be maintained via Cloud Functions responding to transactions and settlements.
  - UI behavior:
    - Prominent card showing “You owe” vs “You’re owed”.
    - Use clear colors and sign conventions.
  - Data flow:
    - Read stats in real time from Firestore.
    - Handle loading states and errors.

- **3.2. Monthly Spending Summary**

  - Define what counts as personal spending:
    - Only amounts where user is payer and cost was not split?
    - Or user’s share in all transactions (including shared)?
  - Design calculation logic (to be implemented via queries and/or Cloud Functions later):
    - Filter transactions by current month and user involvement.
    - Sum amounts according to chosen definition.
  - UI:
    - Start with a simple numeric summary.
    - Plan for a future enhancement with graph visualization.

- **3.3. Activity Feed**
  - Content:
    - Recent transactions and settlements involving the current user.
    - Include both personal and shared expenses.
  - Data model and queries:
    - List latest items from `transactions` and `settlements` collections where:
      - user is payer or participant (transactions), OR
      - user is payer or receiver (settlements).
    - Define sorting rules (by timestamp descending).
  - UX:
    - Each item shows title, type (expense/settlement), amount, date, and involved friends.
    - Tapping an item opens detail view (transaction detail or settlement detail).

---

## 4. Transaction Management (Module 3) [x]

**Goal:** Allow users to create, view, and edit transactions, including splitting with friends.

- **4.1. Transaction Data Model Confirmation**

  - `transactions` collection document fields:
    - `id`, `title`, `amount`, `category`, `date`, `created_by`, `version`, `participants` array.
  - `participants` array details:
    - Each entry has `uid`, `amount`, `status` (e.g., `active`, `rejected`).
    - Creator (payer) is implicitly responsible for the full `amount`, minus amounts assigned to participants.
  - Document invariants:
    - Sum of participants’ `amount` values must be less than or equal to total `amount`.
    - Only creator is the payer; no exceptions.

- **4.2. Create Transaction Flow**

  - UX:
    - Accessed via floating action button or tab button (“+ Transaction”).
    - Form fields: Title, Amount, Category, Date (default: now), Friends to split with, Split mode (equal/custom).
  - Friend selection:
    - Source options from accepted friends.
    - Multi-select list with avatars and display names.
  - Split logic (no code, just behavior):
    - Equal split:
      - Divide total by number of people (creator + selected friends).
      - Document how to handle rounding (e.g., last participant adjusts for cents).
    - Custom split:
      - Allow the user to set each participant’s amount.
      - Validate that the total of custom amounts is not greater than `amount`.
  - Saving behavior:
    - When user saves, create a new transaction document with:
      - `created_by` = current user.
      - `version` = 1.
      - `participants` containing all selected friends and their amounts.
    - Immediately update UI with optimistic response while backend processes.

- **4.3. View Transaction**

  - Detail screen content:
    - Title, total amount, category icon, date.
    - Payer (creator) information.
    - List of participants with their shares and statuses.
  - Entry points:
    - From dashboard feed.
    - From transactions list (if separate).
    - From notifications.

- **4.4. Edit Transaction with Optimistic Concurrency**

  - Editing permissions:
    - Only `created_by` can edit or delete a transaction.
  - Loading an editable transaction:
    - Fetch document along with its current `version` field.
    - Store this version locally as “loadedVersion”.
  - Save behavior:
    - When saving changes, require that the remote `version` equals `loadedVersion`.
    - If they match, apply update and increment `version` by 1.
    - If they do not match, reject update and show message: “Data has changed. Please refresh.”
  - UX for conflicts:
    - Provide a clear dialog when conflict is detected.
    - Offer a “Reload transaction” option.

- **4.5. Offline Handling for Transactions**
  - Policy:
    - Allow viewing cached transactions offline.
    - Disable editing for shared transactions when offline to avoid conflicts.
  - UX implementation plan:
    - Indicate offline status in the UI.
    - Disable save button with explanation when offline and transaction is shared.

---

## 5. Settlements (Module 4) [x]

**Goal:** Allow users to settle debts and require approval from the receiver.

- **5.1. Settlements Data Model Confirmation**

  - `settlements` collection fields:
    - `id`, `payer_id`, `receiver_id`, `amount`, `status`, `timestamp`.
  - States:
    - `pending` when created.
    - `completed` when receiver confirms.
    - (Optional later) `rejected` or `canceled`.

- **5.2. “Settle Up” Flow**

  - Entry point:
    - From a friend detail screen or balances view (e.g., “Settle up with Alice”).
  - Form behavior:
    - Show current net balance between the two users (from aggregates or derived from stats).
    - Allow payer to enter settlement amount and optional note (e.g., payment method).
  - Upon submission:
    - Create a `settlements` document with `status = pending`.
    - Notify the receiver.

- **5.3. Approval Flow**

  - Receiver sees pending settlements:
    - Dedicated list in dashboard or notifications.
    - Each item shows payer, amount, and note.
  - Actions:
    - Approve: change `status` to `completed`.
    - (Optional) Reject: change `status` to `rejected` and optionally allow reason.
  - After approval:
    - Cloud Function adjusts users’ `stats` to reflect the payment.

- **5.4. History & Audit Trail**

  - The original transactions remain in history.
  - Settlements are separate records and do not delete or modify originals.
  - Detail view for settlement should show:
    - Who paid, who received, when, how much, and status.

- **5.5. Security Rules (Settlements)**
  - Only `payer_id` may create a settlement record.
  - Only `receiver_id` may change `status` to `completed` (or `rejected`).
  - Both payer and receiver may read the settlement document.

---

## 6. Notifications (Module 5)

**Goal:** Implement user notifications for tags, disputes, and settlements.

- **6.1. FCM Setup**

  - Configure Firebase Cloud Messaging for Expo:
    - Decide on push provider integration strategy with Expo.
    - Obtain and store device FCM token in `users.fcm_token`.
  - Permission flow:
    - Ask for notification permissions at a sensible time (not on first launch if possible).
    - Provide explanation for why notifications are useful.

- **6.2. Notification Types & Triggers**

  - Tag Alert:
    - Trigger: new transaction where user is added as participant.
    - Message: “Alice added you to 'Dinner' ($25).”
  - Dispute Alert:
    - Trigger: participant removes themselves from a transaction.
    - Message: “Bob removed himself from 'Uber Ride'.”
  - Settlement Alert:
    - Trigger: payer creates a new settlement.
    - Message: “Charlie marked $50 as paid. Confirm?”
  - Define mapping between Firestore events and Cloud Functions that send notifications.

- **6.3. In‑App Notification UX**

  - Notification center screen:
    - Show list of notifications with type, short description, timestamp, and navigation destination.
  - Behavior when tapped:
    - For tag alerts: open transaction detail.
    - For disputes: open transaction detail or dispute resolution info.
    - For settlement alerts: open settlement approval screen.

- **6.4. Handling Disputes & Self‑Removal**
  - Participant options:
    - “Remove myself from this transaction” (dispute).
  - Data model changes:
    - On dispute, set participant’s `status` to `rejected` (or remove participant entry, but status flag is preferable for history).
  - Effects:
    - Cloud Function recalculates aggregate balances.
    - Creator receives a dispute notification.

---

## 7. Concurrency & Data Integrity

**Goal:** Enforce optimistic concurrency on transactions and keep balances accurate.

- **7.1. Transaction Versioning Enforcement**

  - Ensure `version` field exists on every transaction document.
  - Document rules:
    - On creation, version starts at 1.
    - On any update, the client must provide the version it last read and only proceed if it matches the current version.
    - On success, increment version by 1.
  - Implement consistent failure behavior:
    - If versions mismatch, no update occurs, and the user must reload.

- **7.2. Preventing Concurrent Edits**

  - App UX:
    - Consider preventing multiple edit screens for the same transaction within the app (e.g., if user navigates away, discard edits or sync state properly).
  - Documentation:
    - Describe how backend will reject concurrent updates using Firestore transactions or atomic operations.

- **7.3. Aggregate Stats Consistency**
  - Clearly define how per‑user stats (`total_owed_to_me`, `total_i_owe`) are computed:
    - Contributions from transactions.
    - Adjustments from settlements.
    - Adjustments from disputes (participant removals).
  - Plan Cloud Functions responsibilities:
    - Listeners on `transactions` create/update/delete.
    - Listeners on `settlements` create/status change.
    - Recalculate and update affected users’ `stats` in a consistent manner.
  - Define how to handle retroactive changes (e.g., editing past transactions) in aggregates.

---

## 8. Firestore Security Rules (High‑Level Plan)

**Goal:** Protect data according to the rules described in the concept.

- **8.1. Users Rules**

  - Users can read their own `users` document.
  - Users may read limited public data about others (e.g., username, display name, avatar) when searching or viewing friends.
  - Users can update only their own profile fields.

- **8.2. Friends Rules**

  - Only the two UIDs in `users` array can read that `friends` document.
  - Only one of these users can create the document (the requester).
  - Only the intended receiver can approve (change status to `accepted`).

- **8.3. Transactions Rules**

  - Read access:
    - A user can read a transaction if they are `created_by` or are in `participants`.
  - Write access:
    - Only `created_by` can create, update, or delete (besides certain status changes like participant disputes).
    - Updates must enforce version matching (e.g., check `version` equality before allowing writes).
  - Dispute/self‑removal:
    - Define policy allowing participants to mark their own `status` as `rejected` or remove themselves.
    - Ensure they cannot modify others’ statuses or core transaction fields.

- **8.4. Settlements Rules**

  - Read access:
    - Only `payer_id` and `receiver_id` can read a settlement.
  - Write access:
    - `payer_id` can create a new settlement.
    - Only `receiver_id` can update status from `pending` to `completed`.

- **8.5. Cloud Functions & Privileged Operations**
  - Define which updates must go through Cloud Functions (e.g., aggregate recalculation) versus direct client writes.
  - Document how Functions will validate inputs and enforce invariants.

---

## 9. State Management & Caching Strategy

**Goal:** Ensure smooth UX with cached data and controlled network usage.

- **9.1. Library Choice**

  - Confirm whether to use React Query, Zustand with custom caching, or a combination.
  - Define patterns:
    - For server state (Firestore data), use React Query or similar.
    - For local UI state (filters, toggles), use context or Zustand.

- **9.2. Caching Behavior**

  - Transactions:
    - Cache recent transactions per user.
    - Decide staleness and refetch intervals.
  - Friends and users:
    - Cache friends list and user profiles for quick rendering.
  - Notifications:
    - Cache notification list with background sync.

- **9.3. Offline Support (Read‑Only)**
  - Decide on Firestore offline persistence usage.
  - Define how the app will behave when offline:
    - Transactions and history: readable but not editable (for shared ones).
    - Indicate last updated time and offline badge.

---

## 10. UX & Visual Polish [x]

**Goal:** Make the app intuitive, attractive, and consistent.

- **10.1. Category Icons & Visual Language**

  - Define standard categories and assign icons/emojis (e.g., Food, Transport, Groceries, Entertainment).
  - Ensure categories are shown consistently across create form, detail view, and dashboard summary.

- **10.2. Animations & Micro‑Interactions**

  - Subtle feedback on actions:
    - Button presses with haptics (where supported).
    - Success/failure toasts or banners.
  - Smooth navigation transitions between major screens.

- **10.3. Empty States & Error States**

  - Define empty state designs for:
    - No friends yet.
    - No transactions yet.
    - No settlements.
  - Design global error presentation (e.g., banner at top) for network or auth issues.

- **10.4. Accessibility & Localization (Foundations)**
  - Use accessible touch targets and contrast.
  - Prepare copy so it can be localized later (no hard‑coded strings deep in logic).

---

## 11. Testing & Quality

**Goal:** Ensure reliability via systematic testing and validation.

- **11.1. Testing Strategy**

  - Unit tests for core pure logic (e.g., split calculations, net balance computation) – to be implemented later.
  - Integration tests for auth flows and navigation.
  - Manual QA checklists for critical flows:
    - Sign up, login, logout, password reset.
    - Add friend, accept request.
    - Create transaction (equal and custom), edit, dispute.
    - Create and approve settlement.
    - Receive and act on notifications.

- **11.2. Development Environments**

  - Have separate dev and staging environments in Firebase.
  - Use test accounts and mock data sets for QA.

- **11.3. Performance Considerations**
  - Monitor query counts and Firestore usage.
  - Avoid unbounded lists (use pagination or lazy loading where needed).

---

## 12. Release & Iteration Plan

**Goal:** Move from MVP to stable release in phased milestones.

- **12.1. MVP Scope**

  - Auth (email/password) with username and basic profile.
  - Friends (search by username, send/accept requests).
  - Transactions:
    - Create, view, edit.
    - Equal splits only initially.
    - Basic concurrency control.
  - Simple dashboard with net balance and basic activity feed.

- **12.2. Post‑MVP Enhancements**

  - Custom split UI.
  - Settlements with approval.
  - Push notifications.
  - Category icons and improved dashboard graphs.
  - Offline read‑only mode.

- **12.3. Production Hardening**

  - Full security rules audit.
  - Load testing of Firestore usage patterns.
  - Edge‑case handling (e.g., deleting users, changing usernames).

- **12.4. Analytics & Feedback Loop (Optional Later)**
  - Add basic analytics (screen views, key events like “transaction_created”).
  - In‑app feedback link to collect user suggestions or bug reports.

---

## 13. Work Breakdown & Ordering

Below is a recommended implementation order for actual development (high‑level sprints):

1. Foundations: project setup, theming, navigation, Firebase config, auth state wiring.
2. Auth & Onboarding: email/password flows, username/profile setup, `users` collection.
3. Friends: search, friend requests, `friends` collection, basic security rules.
4. Transactions (MVP): create, list, view, equal split, optimistic concurrency, UI.
5. Dashboard (MVP): net balance card, latest activity list.
6. Aggregates & Functions: Cloud Functions to keep `stats` accurate.
7. Settlements: `settlements` collection, “Settle up” and approval flows, stats integration.
8. Notifications: FCM setup, push + in‑app notification center, disputes and settlements alerts.
9. Offline & Caching: refine caching, disable risky operations offline, performance tuning.
10. UX Polish & QA: category icons, graphs, animations, accessibility passes, testing.
11. Security & Release: security rules finalization, environment separation, app store deployment (if mobile release is planned).

This plan should guide implementation from empty shell to a fully functional Budgett app, while keeping features scoped and ordered for safe, iterative delivery.
