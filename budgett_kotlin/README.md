# Budgett Android

Standalone Android project. See [spec.md](spec.md) for the product contract and [plan.md](plan.md) for progress.

## Build on macOS

Follow the complete [macOS build guide](MAC_BUILD_GUIDE.md) for Android Studio, Java, Firebase, debug and release builds, signing, device testing and measurements.

Debug and release share the application ID `com.budgett.app` and select the matching Firebase client in `app/google-services.json`. They cannot coexist on the same device. The project uses SDK 36, Gradle 9.1.0 and Android Gradle Plugin 9.0.1. Open this folder in Android Studio. From its Terminal, run `./gradlew :app:testDebugUnitTest :app:assembleDebug` after installing the SDK and configuring a test Firebase Android app.

## Verification status

See [plan.md](plan.md) for phase records and release gates. The current environment could not start Gradle or produce an APK. Android builds, device performance and Firebase integration remain unverified. Cross-user payment rejection needs an authorized backend or redesigned transition under the existing account rules.

## Project documents

- [spec.md](spec.md) contains the product contract and performance targets.
- [phase6-decisions.md](phase6-decisions.md) describes settlement and expiry behavior.
- [local-data-migration.md](local-data-migration.md) describes local backup and import.
- [MAC_BUILD_GUIDE.md](MAC_BUILD_GUIDE.md) covers build and release preparation.
