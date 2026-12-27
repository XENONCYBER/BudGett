# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Android release builds

- `npm run build:android` creates the Android App Bundle for Google Play. Play delivers the native libraries and resources for each device.
- `npm run build:android:apk` creates a direct-install APK for ARM64 phones. The EAS `preview` profile still creates the universal APK for other Android devices and emulators.
- Compare Google Play's per-device download size separately from the size of either build file.

Configure the `EXPO_PUBLIC_FIREBASE_*` variables in the EAS build environment. For local Expo builds, use `.env.local`. Apply the composite indexes in `firestore.indexes.json` to the matching Firebase project and wait until they are ready before distributing the app. The new queries use them to load recent transactions, monthly totals, and shared and pending settlement records.

## Sign-in setup

- In Firebase Authentication, enable **Email/Password** and **Google**. Set the project support email and check the Password reset email template. Budgett sends Firebase’s hosted reset link. For an existing user, open the link and sign in with the new password to verify the full flow.
- Set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` to the Firebase project’s Web OAuth client ID for mobile builds. Register `com.budgett.app` as an Android app with the SHA-1 certificate for each build you distribute, including the Google Play signing certificate for Play installs.
- For iOS, also set `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` to the iOS OAuth client ID for `com.budgett.app`. Expo derives the callback URL scheme from it. Rebuild the native app after setting these values. Google sign-in on mobile requires a Budgett build.
- On web, add the deployed hostname to Firebase Authentication’s authorized domains. Google sign-in uses Firebase’s browser popup. New Google users complete a Budgett profile after their first sign-in.

Set public client IDs in the EAS build environment or `.env.local`. The shared local `env.local` file is also supported. These are public client IDs. Keep OAuth client secrets in Google/Firebase, outside the app environment.

[Expo Google authentication](https://docs.expo.dev/guides/google-authentication/) · [Firebase Google sign-in](https://firebase.google.com/docs/auth/web/google-signin) · [Firebase password reset](https://firebase.google.com/docs/auth/web/manage-users#send_a_password_reset_email)

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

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
