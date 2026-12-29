# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Android release builds

- `npm run build:android` creates the Android App Bundle for Google Play. Play delivers the native libraries and resources for each device.
- `npm run build:android:apk` creates a direct-install APK for ARM64 phones. The EAS `preview` profile still creates the universal APK for other Android devices and emulators.
- Compare ARM64 APK files built with the same profile. Measure Play download and installed storage separately. [Android build formats](https://docs.expo.dev/build-reference/apk/)

Configure the `EXPO_PUBLIC_FIREBASE_*` variables in the EAS build environment. For local Expo builds, use `.env.local`. Apply the composite indexes in `firestore.indexes.json` to the matching Firebase project and wait until they are ready before distributing the app. The new queries use them to load recent transactions, monthly totals, and shared and pending settlement records.

## Sign-in setup

- In Firebase Authentication, enable **Email/Password** and **Google**. Set the project support email and check the Password reset email template. Budgett sends Firebase’s hosted reset link. For an existing user, open the link and sign in with the new password to verify the full flow.
- Set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` to the Firebase project’s Web OAuth client ID for mobile builds. Register `com.budgett.app` as an Android app with the SHA-1 certificate for each build you distribute, including the Google Play signing certificate for Play installs.
- For iOS, also set `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` to the iOS OAuth client ID for `com.budgett.app`. Expo derives the callback URL scheme from it. Rebuild the native app after setting these values. Google sign-in on mobile requires a Budgett build.
- Google sign-in uses the native picker on supported builds. On web, use email and password. A new Google user completes a Budgett profile after signing in. An existing user can connect Google from Profile and sign-in.

Set public client IDs in the EAS build environment or `.env.local`. The shared local `env.local` file is also supported. These are public client IDs. Keep OAuth client secrets in Google/Firebase, outside the app environment.

[Expo Google authentication](https://docs.expo.dev/guides/google-authentication/) · [Firebase Google sign-in](https://firebase.google.com/docs/auth/web/google-signin) · [Firebase password reset](https://firebase.google.com/docs/auth/web/manage-users#send_a_password_reset_email)

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app in Expo Go after a dependency upgrade

   ```bash
   npx expo start --go --clear
   ```

Use an [Expo Go client for SDK 58](https://expo.dev/go) to open the development server. For native Google sign-in and Android remote push, test with a [Budgett development build](https://docs.expo.dev/develop/development-builds/introduction/) or a signed preview APK. [Expo Notifications](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/)

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.

## Personal data, planning, and notifications

- **Settings → Backup and import** exports a personal JSON backup and previews missing records before restore. It does not overwrite existing records, adjust the balances of existing wallets on restore, or recreate shared splits and settlements. CSV import is separate. Confirm the destination wallet, date order, and balance change before importing.
- **Settings → Recurring entries and budgets** manages weekly, monthly, and yearly entries and per-category monthly limits. Posting a due occurrence and updating its wallet happen in the same transaction.
- **Settings → Notifications** requests Android notification permission. On-device reminders and live activity alerts work without Cloud Functions. Remote delivery while Budgett is closed uses FCM on Android. Test delivery on a fresh signed build with the notification permission granted.
- Deploy the updated personal data rules with `npx firebase deploy --only firestore:rules --project budgett-b0dec`. There are no new composite indexes for these features.
- Background push and server-verified settlement refunds require Cloud Functions on Blaze. Deploy `npx firebase deploy --only functions --project budgett-b0dec` after billing is enabled, and give the Functions runtime service account FCM send access if delivery requires it. Once the backend is live, set `EXPO_PUBLIC_BUDGETT_SERVER_ENABLED=1` in the EAS environments used to distribute the app and build a new Android release. Before then, legacy settlement recording and approval remain available. Older pending payments without a server receipt require review before a refund.

## Wallet transfers, currency, and statements

- **Settings → Manage Accounts → Wallet transfers** records an atomic debit and credit. With different currencies, enter the actual amount on each side. No live exchange rate is used. Transfers and reversals are listed separately from income and expense reports.
- Set a currency when creating a wallet, or assign one to an older untagged wallet. An assigned wallet currency stays fixed. Personal reports keep currencies separate. Shared expenses still use the default currency.
- **Settings → Manage Accounts → Reconcile a statement** accepts CSV files with Date and Description plus either a signed Amount or Debit and Credit. Budgett suggests entries with the same signed amount within three days. Confirm or undo matches without changing balances.
- Recurring entries show their wallet and offer **Change wallet**. Use **Edit** to set a new amount when moving a recurring entry to a different currency.

## Accounts overview, cards, and investments

- Open **Accounts overview** from the home balance card or Settings. It separates spendable cash, card debt, broker cash, and estimated holding values. Net worth is listed by currency.
- Use **Payment methods** to give a bank-linked UPI method or a debit card a nickname. You can keep the last four digits of a debit card. Choose the method when entering a transaction. Archived methods stay on past transactions.
- Add a credit card wallet, record its purchases there, and enter its statement dates and amounts under **Credit cards**. For a repayment, record a wallet transfer and apply it to a statement. You can also apply a transfer you already recorded. Both transfer legs can be reconciled without counting the repayment as a new expense. Enable device reminders to get alerts before and on unpaid statement due dates.
- For investments, add a broker wallet with its current cash balance and add existing holdings separately. Configure future trades and dividends from a holding. To import opening holdings, use a CSV with Symbol, Name, Quantity, Cost Basis, and Current Price in the selected broker currency. Valuations use prices you enter. Sale gains use proportional average cost for tracking.
- Personal backups include linked methods, statements, holdings, and investment activity. Restore adds missing records and preserves the balances of wallets that already exist.
