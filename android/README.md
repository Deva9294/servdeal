# ServDeal Android

Native Android client built with Kotlin and Jetpack Compose. This is not a WebView wrapper.

## Backend

The app connects directly to the existing ServDeal Express API at:
`https://servdeal-backend.onrender.com/api/v1/`

The website and Android app use the same MongoDB-backed accounts, service catalogue, bookings, payments and role data.

## Native app capabilities

- First-launch onboarding and branded native splash / launcher icon using the ServDeal website app mark.
- Secure session persistence with Android Keystore-backed storage.
- Native notification permission, notification centre and periodic WorkManager sync (Android's minimum periodic interval is 15 minutes).
- Customer service discovery, booking, booking tracking, payment checkout and wallet.
- Provider booking actions, availability and payout requests/history.
- Worker skill registration, GPS-based 20 km job discovery, applications and availability.
- Employer profile, GPS-backed job posting and job management.
- Admin overview and provider payout release/rejection with actual payment reference.

Real-time push delivery through FCM is not configured in this repository yet. Background notification sync is a fallback, not an instant push guarantee. A Firebase Android app configuration and server-side FCM integration are required for real-time push.

## Build

Open this `android/` folder in Android Studio (JDK 17, Android SDK 35), or run:
`gradle assembleDebug`

APK output:
`app/build/outputs/apk/debug/app-debug.apk`

GitHub Actions builds the debug APK on pushes affecting `android/**` and on pull requests. The APK is published as a workflow artifact.

The debug APK is installable for testing. A Play Store / production release requires a protected release signing key and physical-device validation.
