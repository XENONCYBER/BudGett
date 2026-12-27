# Budgett Android build guide for macOS

This guide builds the standalone Kotlin app in `budgett_kotlin`. The Android Studio project uses Gradle 9.1.0, Android Gradle Plugin 9.0.1, Kotlin 2.2.10, SDK 36, minimum Android 8.0 (API 26) and target API 36. No iOS, Expo or Node installation is needed for the Kotlin build.

## 1. Check your Mac

You can use the Android Studio and Java already installed. Open Terminal and run

```sh
uname -m
java -version
/usr/libexec/java_home -V
```

`arm64` means Apple Silicon. Use an ARM64 emulator image on that Mac. On Intel, use an x86_64 image. Android Studio's bundled JetBrains Runtime is normally sufficient. This project needs JDK 17 or a Gradle-compatible newer JDK. JDK 17 or 21 is a sensible choice. If Java is missing from Terminal, Android Studio can still have its own runtime.

For the bundled runtime, with Android Studio installed in Applications

```sh
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
export PATH="$JAVA_HOME/bin:$PATH"
java -version
```

If you installed JDK 17 separately, use `export JAVA_HOME=$(/usr/libexec/java_home -v 17)` instead. Check that the command succeeds. Add the chosen export lines to `~/.zshrc` if you want them in every new Terminal. Match the Gradle JDK in Android Studio to the Terminal JDK. The runtime that runs Gradle and the Java 17 target for app code are separate settings.

## 2. Install Android components

1. If needed, download [Android Studio](https://developer.android.com/studio), select the build for your Mac, drag it into Applications and complete the setup wizard.
2. Open Android Studio → Settings → Languages & Frameworks → Android SDK, or Tools → SDK Manager. Install **Android SDK Platform 36**.
3. In SDK Tools install **Android SDK Build-Tools 36.0.0**, **Android SDK Platform-Tools**, **Android SDK Command-line Tools (latest)** and **Android Emulator** if using an emulator. Enable “Show Package Details” to select Build-Tools 36.0.0.
4. In Settings → Build, Execution, Deployment → Build Tools → Gradle, select the bundled JDK or your installed JDK 17/21 as Gradle JDK.
5. In Device Manager, create a phone with an API 36 system image matching your Mac architecture. A Google APIs or Google Play image is useful for Firebase testing. Alternatively connect an Android phone, enable Developer options and USB debugging, and approve its debugging prompt.

The usual SDK location is `~/Library/Android/sdk`. Adjust if SDK Manager shows another path.

```sh
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
adb version
adb devices
```

If using Terminal, put these exports in `~/.zshrc` as needed. Android Studio can also write the untracked `local.properties` with `sdk.dir` automatically. Never copy a Linux SDK path to the Mac.

## 3. Open the project

Copy or clone the repository to the Mac, including `budgett_kotlin/gradlew` and `budgett_kotlin/gradle/wrapper/`. Use Android Studio → Open and select the **budgett_kotlin** folder containing `settings.gradle.kts`. Trust the project if it is your copy, then allow Gradle sync to finish. Do not accept an automatic Gradle or plugin upgrade before the first build.

In Terminal, replace the path below with your actual checkout

```sh
cd "/path/to/budgett/budgett_kotlin"
chmod +x gradlew
./gradlew --version
./gradlew :app:tasks
```

The first sync downloads Gradle and dependencies and needs internet access. The wrapper supplies Gradle. No separate Gradle installation is required.

## 4. Configure Firebase safely

Use a separate **test Firebase project** with Email/Password Authentication enabled, Firestore created, and Cloud Storage enabled for avatar uploads. Do not point development builds at production data. Configure and test the security rules in that test project before exercising financial writes.

1. The downloaded `app/google-services.json` contains a client for `com.budgett.app` and one for `com.budgett.budgett`. Both debug and release now use `com.budgett.app`. The Google services plugin selects the matching client automatically.
2. Keep the file at `budgett_kotlin/app/google-services.json`. It is ignored by Git. The selected Firebase App ID is `1:475417108980:android:8caf6687fca0bfab0ed9a1`.
3. Both builds connect to the same Firebase project when using this file. Use a separate test Firebase project and matching JSON for development to avoid changing production data. If you need different backends, use variant-specific JSON files under `app/src/debug/` and `app/src/release/` with the same package name.
4. The other registered client, `com.budgett.budgett`, is unused by this app. SHA fingerprints are only needed for features that require them, such as Google sign-in.
The build also accepts the existing `env.local` fallback when no Google services file exists. It checks `budgett_kotlin/env.local` then the repository root, with environment variables taking precedence. The fallback expects `EXPO_PUBLIC_FIREBASE_APP_ID`, `EXPO_PUBLIC_FIREBASE_API_KEY`, `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `EXPO_PUBLIC_FIREBASE_PROJECT_ID` and `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET`. The previously supplied app ID was a **Web** ID. Use the Android JSON for verified testing. If any variant JSON is present, the Google services plugin is enabled and every variant you build needs a matching file. Without a valid configuration the app may show the Firebase setup screen.

### Google sign-in

In Firebase Console, enable **Authentication → Sign-in method → Google** and select the project support email. Under **Project settings → Your apps → com.budgett.app**, add the SHA-1 certificate fingerprint for each build you install. For a Gradle-signed build run `./gradlew :app:signingReport` on the Mac with the same signing configuration. For Play-delivered builds use the Play app signing certificate. The test key used to sign the previous APK has SHA-1 `63:3A:1A:29:30:5A:79:D6:84:F7:4E:A4:43:C7:A4:89:13:7C:00:CB`.

Download the refreshed Android JSON into `app/google-services.json` and rebuild. The Google services plugin supplies the web client ID used by Credential Manager. On a phone with Google Play services, tap **Continue with Google**. Check an existing Budgett user, a new user who needs a username, picker cancellation, and signing out and switching accounts. [Firebase Android Google sign-in](https://firebase.google.com/docs/auth/android/google-signin)

### Indexes and rules

`firestore.phase6.indexes.json` includes prior Kotlin query indexes and the Phase 6 additions. Merge it with the existing `../firestore.indexes.json` for the test project. Preserve any existing field overrides. One way to generate a local merged file from the Kotlin directory is

```sh
python3 - <<'PY'
import json
from pathlib import Path
base = json.loads(Path("../firestore.indexes.json").read_text())
extra = json.loads(Path("firestore.phase6.indexes.json").read_text())
seen = {json.dumps(x, sort_keys=True) for x in base["indexes"]}
for index in extra["indexes"]:
    key = json.dumps(index, sort_keys=True)
    if key not in seen:
        base["indexes"].append(index)
        seen.add(key)
Path("firestore.test.indexes.json").write_text(json.dumps(base, indent=2) + "\n")
PY
```

The local `firebase.test.json` and `firestore.test.indexes.json` files are already provided. Review the indexes before deployment. The config only points to indexes and contains no project ID or security rules. The Firebase CLI is optional for building. If using it, install the [Firebase CLI](https://firebase.google.com/docs/cli), log in, and explicitly select the test project for every deployment. From the `budgett_kotlin` directory, use

```sh
firebase deploy --only firestore:indexes --config firebase.test.json --project YOUR_TEST_PROJECT_ID
```

Check the project ID before running. Index creation can take time. Do not deploy the repository's default configuration without checking its project. Test rules with two users and unauthorized users. The existing account rules allow only the owner to read or update an account. Rejecting another user's pending payment currently requires updating the payer's account, so that flow is blocked by those rules. Use a narrowly authorized trusted backend or redesign the transition before release. Do not grant broad cross-user account access. Also verify rules for linked shared records, username changes and avatar files under `avatars/{uid}/profile_*.jpg`. No production rules or indexes were deployed by this work.

## 5. Build and run a debug APK

From `budgett_kotlin`

```sh
./gradlew :app:testDebugUnitTest :app:lintDebug :app:assembleDebug
```

The APK is normally at `app/build/outputs/apk/debug/app-debug.apk`. Unit test reports are in `app/build/reports/tests/testDebugUnitTest/` and lint reports in `app/build/reports/`. Fix reported errors before proceeding.

With an emulator or phone connected

```sh
adb devices
./gradlew :app:installDebug
adb shell am start -n com.budgett.app/com.budgett.app.MainActivity
```

You can also select the app and device in Android Studio and press Run. Debug and release both have ID `com.budgett.app`. Only one can be installed on a device at a time. A debug-signed build cannot update a release-signed installation. Use a separate test device or back up local data before uninstalling an existing app. If multiple devices are attached, use `adb -s DEVICE_SERIAL` or select one in Studio.

## 6. Build release artifacts

Release shrinking and minification are enabled. Without signing variables, Gradle can produce unsigned release artifacts for inspection. A direct-install release APK must be signed.

```sh
./gradlew :app:assembleRelease :app:bundleRelease
```

Look in `app/build/outputs/apk/release/` and `app/build/outputs/bundle/release/app-release.aab`. Unsigned APK filenames can include `-unsigned`. AABs are for distribution tooling and cannot be installed directly with adb.

### Signed test release

For a disposable test key only, generate one interactively

```sh
mkdir -p "$HOME/.android"
keytool -genkeypair -v -keystore "$HOME/.android/budgett-test.jks" -alias budgett-test -keyalg RSA -keysize 2048 -validity 3650
```

Set the signing values in the same Terminal. Enter passwords when prompted so they do not enter shell history.

```zsh
export BUDGETT_KEYSTORE="$HOME/.android/budgett-test.jks"
export BUDGETT_KEY_ALIAS="budgett-test"
read -s "BUDGETT_STORE_PASSWORD?Keystore password: "; echo
export BUDGETT_STORE_PASSWORD
read -s "BUDGETT_KEY_PASSWORD?Key password: "; echo
export BUDGETT_KEY_PASSWORD
./gradlew :app:assembleRelease :app:bundleRelease
unset BUDGETT_KEYSTORE BUDGETT_KEY_ALIAS BUDGETT_STORE_PASSWORD BUDGETT_KEY_PASSWORD
```

If the key password is the same as the store password, enter it again. These variables are read only for local signing. Do not commit keys or passwords. A signed release APK is normally `app/build/outputs/apk/release/app-release.apk`. Install it on a test device with `adb install -r app/build/outputs/apk/release/app-release.apk`. Different signing keys cannot update an existing installation with the same package. Uninstalling deletes local app data, so use a test device or back up first.

For an existing Play app, use its established application ID and authorized upload key with Play App Signing. Check the existing Play version code and raise the project version code above it before an update. Do not use the disposable key for a production release. Confirm signing ownership and Firebase configuration before uploading. No publication is included in this phase.

## 7. Measure size

```sh
python3 tools/release_report.py \
  --artifact app/build/outputs/apk/release/app-release.apk \
  --artifact app/build/outputs/bundle/release/app-release.aab
```

Adjust the APK filename for an unsigned build. The report gives file sizes and compressed/uncompressed ZIP entry groups. These are not Play download sizes. In Android Studio use Build → Analyze APK to inspect DEX, resources and native libraries. Compare a signed, minified release against the original release using equivalent measurements.

For device-specific estimates, download [bundletool](https://developer.android.com/tools/bundletool) from its official release links and connect a device

```sh
java -jar /path/to/bundletool-all.jar get-device-spec --output=device.json
java -jar /path/to/bundletool-all.jar build-apks --bundle=app/build/outputs/bundle/release/app-release.aab --output=budgett-test.apks --device-spec=device.json
java -jar /path/to/bundletool-all.jar get-size total --apks=budgett-test.apks --device-spec=device.json
```

Bundletool may use a debug key for generated APKs unless supplied a signing key. Use test artifacts only. Play Console's App Bundle Explorer and internal testing provide Play-specific download estimates. The earlier 90–100 MB figure has not been independently measured.

## 8. Measure startup and scrolling

Install the signed, optimized release on a test Android device. Sign in with a test account, allow initial sync, and keep the same device, network and dataset across runs.

```sh
python3 tools/release_report.py --package com.budgett.app --runs 20 > startup-release.json
```

This force-stops and launches the test package repeatedly. It does not erase app data. The reported median and p90 use Android's activity `TotalTime` in milliseconds. This measures initial activity display, including the launch/session screen, and does not prove the dashboard is usable. Measure the time to interactive cached Home separately with Android Studio System Trace or a [Macrobenchmark](https://developer.android.com/topic/performance/benchmarking/macrobenchmark-overview) test on a profileable, non-debuggable build. The release manifest enables shell profiling. Use a physical mid-range device for representative results.

Repeat signed out, cached signed in, fresh online sign-in, offline with cache and a large history. Record network conditions, device model, Android version and build variant. Use Android Studio Profiler/System Trace to inspect main-thread work and frame timing while scrolling Activity and People. Debug builds are useful for functional checks, not final performance numbers.

Initial goals are below 25 MB Play download, cold-start median below 1.5 s to meaningful UI and below 2 s to usable cached Home. These are targets, not measured results. Record actual results and investigate regressions before release.

## 9. Release verification

- Run unit tests, lint, debug and minified release builds. Test the signed release on a physical device and emulator.
- Verify signup, login, reset, profile editing, photo upload, password change and sign-out.
- Verify account balances through create, edit, delete, split, partial settlement, confirmation and rejection with two test users. Repeat interrupted actions and check for duplicate effects.
- Verify contacts, requests, history pagination, statistics, CSV export, local backup/import, notification settings and user isolation.
- Check offline startup, reconnect, cached data, failed writes, large text, TalkBack, rotation and tablet layout.
- Verify Firestore and Storage authorization, indexes, mixed old/new client compatibility and existing Play signing identity. The cross-user rejection issue above is a release blocker.
- Record the APK/AAB sizes and startup results. Confirm no secrets or local test files are included in version control. Obtain separate approval before publishing.

## Troubleshooting

- **SDK location not found** — check SDK Manager and `ANDROID_HOME`, or let Studio create `local.properties`.
- **Unsupported Java / Gradle JVM** — run `./gradlew --version`, set the JDK in Studio and Terminal to a supported version, then run `./gradlew --stop` and sync again.
- **Platform 36 or Build Tools missing** — install them through SDK Manager and accept the licenses.
- **No matching client in google-services.json** — check the package suffix and JSON location for the selected variant.
- **Firebase not configured** — ensure the correct JSON is included, then rebuild. The Web app ID is provisional.
- **Permission denied** — check test-project Auth, Firestore and Storage rules. Do not disable production security rules.
- **Index required** — review the test project's indexes and wait for creation to finish.
- **Device unauthorized or absent** — unlock the phone, accept USB debugging and run `adb devices` again.
- **INSTALL_FAILED_UPDATE_INCOMPATIBLE** — the installed app has a different signing key. Preserve data before removing a test installation.
- **Release-only crash** — capture `adb logcat`, retain `app/build/outputs/mapping/release/` and inspect the minified build with its mapping file.

## Official references

- [Android Studio installation](https://developer.android.com/studio/install)
- [Android Gradle Plugin 9.0 compatibility](https://developer.android.com/build/releases/agp-9-0-0-release-notes)
- [Java versions in Android builds](https://developer.android.com/build/jdks)
- [Command-line builds](https://developer.android.com/build/building-cmdline)
- [Firebase Android setup](https://firebase.google.com/docs/android/setup)
- [Google services configuration](https://firebase.google.com/docs/android/google-services-plugin-and-file)
- [Bundletool](https://developer.android.com/tools/bundletool)
