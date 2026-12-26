# Phase 6 decisions

| Action | Balance effect |
| --- | --- |
| Request | None. The creditor requests up to the current outstanding amount. |
| Record payment | Atomically move both friendship balances toward zero and debit the payer's selected account. Payment is pending confirmation. |
| Confirm payment | Change status only. The money was already applied. |
| Reject payment | Recipient only. Reverse the original account debit and friendship deltas once, and restore the associated request's remaining amount if applicable. |
| Reject/cancel request | Status only. Either participant may close an outstanding request. |
| Expiry | Requests expire for payment after 15 days. Pending payments remain reviewable after 15 days because their balance effects already occurred. No automatic money movement or approval. |

Shared entries awaiting approval remain manually reviewable after their recorded expiry. A reliable scheduled expiry/approval service would require a separately approved backend deployment. Device time determines displayed expiry and request eligibility until a server-time workflow is introduced.

The inbox is local, partitioned by signed-in UID. It observes recent Firestore records while the app runs and stores read/archive state on the device. It does not deliver push notifications. Expired inbox items are archived and excluded from unread counts.
