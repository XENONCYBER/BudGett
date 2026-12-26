# Local data migration

The Android app stores preferences, categories, quick transactions and inbox entries separately for each signed-in UID. Firebase accounts, transactions, friendships and settlements stay in Firestore and are outside this backup.

## Import and export

Open Profile → Local backup. Export saves a JSON file through Android's document picker. Import accepts a version 1 Budgett backup or the four original Zustand/AsyncStorage values bundled into one JSON object. Files can contain personal information, including notification messages. Keep them in a private location.

The supported keys are `budgett-settings`, `budgett-categories`, `budgett-quick-transactions` and `notification-storage`. Each value may be a JSON object or the original JSON string. A Zustand object may contain a `state` object. The importer accepts `customCategories`, `quickTransactions` and `notifications` arrays. Settings replace the destination account's local preferences. Categories, templates and notifications merge by ID, keeping existing destination records. Deleted inbox IDs remain deleted. Import validates the file before writing. The stores are updated separately, so an interrupted import can be repeated with the same file.

## Existing React Native installation

Android does not expose another application's private AsyncStorage to this app. Obtain the values from the original installation using an authorized debug build or an existing export mechanism. In the original app's development environment, use AsyncStorage's `multiGet` with the four keys above, then serialize the returned key/value pairs as a JSON object. Transfer the file securely to the target device and import while signed in to the matching account. The original data is left untouched. Do not log the values to shared logs.

For a production in-place upgrade, validate the actual application ID, signing configuration, AsyncStorage format and ownership on a test installation first. Automatic extraction from the original application's private storage is not implemented. Verify counts, IDs, timestamps and notification links after import before retiring the original installation. Imported legacy notifications without a usable target remain readable in the inbox.
