# Budgett data and financial logic review

## Scope

Reviewed the existing React Native app's Firestore data stores and the call sites that perform financial operations. Fixes are in the current React Native app. The Kotlin migration remains at Phase 1. No production data was read, modified, repaired or deployed during this work.

## Confirmed issues and changes

| Area | Issue | Change |
| --- | --- | --- |
| Personal transactions | A transaction and its account balance were written separately. A failure between writes could leave a mismatch. | Create the transaction and account increment in one batch. Edits and deletion use a Firestore transaction with the current stored amount. |
| Account changes | Editing the account could apply a delta to the new account without reversing the old account. | Calculate the reversal and new effect separately. Prevent changing a split's total/account independently of its shares. |
| Split expenses | Personal, friend and contact records were created in separate steps. Friend balances were overwritten from stale client state. | Create the main record, linked entries and balance deltas in one batch. Use increments for both sides of friendship balances. |
| Linked records | Deletion only used locally loaded contact entries and omitted linked shared entries. Metadata edits could leave linked descriptions stale. | Discover linked records by ID, read them again in a transaction, reverse unsettled effects and delete together. Propagate title, note and category where applicable. Block deletion when linked entries are settled. |
| Contact entries | Creation/deletion could partially update balances. Repeating mark-settled or restore could adjust a balance twice. | Batch creation and balance changes. Read current entries in a transaction for edits, deletes and state changes; deduplicate IDs and skip unchanged settlement states. |
| Shared entries | Balance changes and document changes were separate; repeated state changes and stale balances could diverge. | Apply current-value deltas and entry changes together. Account for creator/participant perspective. Linked share amount changes and individual deletion are blocked to avoid diverging from the parent. |
| Settlements | Recording a payment wrote the settlement, friendship and account separately. Confirmation used a hard-coded user ID and could apply a balance adjustment again. | Record payment and balance effects together. Confirm status without applying the payment again. Reject a pending payment by reversing its recorded effects in a transaction. Requests do not move money. |
| Requests | Requested settlements were absent from the pending list; payment against a request did not resolve the request. | Show requests, link a recorded payment to its request and reduce or complete the requested amount in the same transaction. |
| Profiles | Username lookup and profile changes could partially succeed or race. Multiple profile fetches could overlap. | Use a transaction for profile/username changes and share in-flight profile reads. Ignore stale profile results after a session change. |
| Friend requests | Accepting a request could update the request without creating the friendship. Repeated sends/accepts could produce duplicates. | Accept in a transaction and use stable IDs for new friendships and requests. Check existing legacy friendships/requests before creating new ones. |
| Deletion | Removing accounts or people with outstanding balances or linked history could strand records. | Guard account, contact and friend deletion. Reject deletion of referenced accounts and contacts linked to personal transactions. Select a replacement default account when possible. |
| Split rounding | Equal splits could store repeating fractional values while displaying rounded amounts. | Allocate whole minor units deterministically. Validate new monetary values to two decimal places and reject over-budget splits. |
| History totals | Statistics and category detail used the 500-record live query limit. | Load complete transaction pages from the server when these screens gain focus, deduplicate by ID and label partial data if loading fails. |
| Session cleanup | Signing out cleared notifications without clearing the unread badge count. | Reset both notification fields. |

## Files and behavior

The financial operations live in `store/personal-ledger.ts`, `contact-ledger.ts`, `shared-ledger.ts`, `settlement-ledger.ts`, `friend-ledger.ts` and `ledger-math.ts`. Existing Zustand stores call these operations. A few screen handlers were adjusted to pass split/request information and avoid duplicate writes. The visual design was not changed.

The settlement rejection path also restores an associated payment request when applicable.

New composite index definitions are recorded in `firestore.indexes.json`. They have not been deployed. Existing collection names and numeric units remain in use.

## Important limitations and outstanding findings

- Firestore transactions require a network connection. Operations that use them now fail when offline rather than relying on queued separate writes. Batch writes can still wait for synchronization. Verify the desired offline experience on devices.
- Existing inconsistent balances or orphaned records have not been repaired. A separate reconciliation process needs representative data and an agreed source of truth. Do not infer historical balances from an incomplete page.
- Linked-record discovery queries run before the transaction. Concurrent additions to the same parent can escape that query. A coordinated server-side ledger or revision protocol would be needed for a strict guarantee across all clients.
- Repeating a create action after an ambiguous network result can still create a second operation with a new document ID. Stable operation IDs and durable retry tracking remain needed.
- Older installed clients can still perform the previous multi-step writes. Coordinate client rollout and validate compatibility before relying on the new behavior.
- Activity, dashboard monthly totals and settlement history still use bounded live subscriptions and can omit older records. Statistics and category detail now load complete transaction pages on focus, which can incur substantial reads on large accounts. Their snapshot refreshes on refocus. Server-side aggregates and paginated Activity/settlement history remain outstanding. Queries ordered by createdAt omit legacy documents missing that field.
- Shared expiry is still processed by a client on snapshots. There is no guaranteed scheduled execution while all clients are closed.
- Legacy pending settlements may have been partially applied by the old code. Rejection assumes the payment was applied when recorded. Reconcile affected historical records before allowing changes to uncertain entries.
- Editing individual linked share amounts is deliberately blocked. Remove and recreate an unsettled parent transaction to change the split. Settled linked entries must be restored before deleting the parent.
- Contact and account deletion use discovery queries and have a similar concurrent-reference window. Large bulk operations are bounded to avoid oversized transactions.
- New friend/request IDs coexist with older random IDs. Verify mixed-version behavior and any existing duplicate friendships using test data.

## Verification

- TypeScript check passed with `npx tsc --noEmit --pretty false`.
- Five arithmetic/validation unit tests passed with `node tests/ledger-math.test.mjs`.
- ESLint passed for the new ledger and history modules. `git diff --check` passed.
- No Firebase emulator or live integration test was run. Transaction behavior, indexes, legacy data and concurrent clients still need testing in an isolated Firebase environment before release.
- No indexes or application builds were deployed.

### Suggested integration cases

1. Create, edit, move and delete a personal transaction; verify both account balances after each action.
2. Split an expense between a friend and contact, then delete it. Verify linked records and both balance directions.
3. Repeat settle/restore and confirm/reject operations; verify no second balance change.
4. Record a partial payment against a request and then the remainder.
5. Open Stats and category detail with over 500 transactions and verify totals against the complete dataset. Test unavailable network and partial-data messaging.
6. Race two profile creations for one username and two accepts of the same friend request.
7. Test offline failure, reconnect, legacy documents, account deletion guards and old/new client coexistence.
