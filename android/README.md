# ServDeal Android

Two separately installable native Android apps built with Kotlin and Jetpack Compose. Neither app is a WebView wrapper.

- **ServDeal Customer** — package `com.servdeal.app`; customer discovery, booking, payment, wallet, tracking and account.
- **ServDeal Provider** — package `com.servdeal.app.provider`; provider bookings, services, availability, earnings/payouts and account.

Each app has its own app data/session storage and launcher label. The apps reject accounts belonging to the other role.

## Backend

The app connects directly to the existing ServDeal Express API at:
`https://servdeal-backend.onrender.com/api/v1/`

The website and Android app use the same MongoDB-backed accounts, service catalogue, bookings, payments and role data.

## Native app capabilities

- First-launch onboarding and native splash / launcher icon using the official square ServDeal logo asset from `frontend/public/images/logo-mono.png`.
- Secure session persistence with Android Keystore-backed storage.
- Native notification permission, notification centre, Firebase Cloud Messaging push delivery, token registration and periodic WorkManager fallback sync (Android's minimum periodic interval is 15 minutes).
- Customer service discovery, booking, booking tracking, payment checkout and wallet.
- Provider booking actions, availability and payout requests/history.
- Worker skill registration, GPS-based 20 km job discovery, applications and availability.
- Employer profile, GPS-backed job posting and job management.
- Admin overview and provider payout release/rejection with actual payment reference.

Firebase Cloud Messaging is wired into the Android client and backend notification dispatcher. Customer Firebase config is `app/google-services.json`; provider flavor config is `app/src/provider/google-services.json`. The provider package is `com.servdeal.app.provider`: register this exact package as a separate Android app in Firebase Console, download its matching `google-services.json`, and replace the provider flavor config before production push testing. To activate server delivery, set Render backend `FIREBASE_SERVICE_ACCOUNT_JSON` to the Firebase Admin service-account JSON. Until server credentials and both app registrations are configured, in-app notifications and periodic WorkManager sync remain available, but instant push delivery must be treated as unverified. Never commit the Admin service-account JSON or private key.

## Build

Open this `android/` folder in Android Studio (JDK 17, Android SDK 35), or run:
`gradle assembleCustomerDebug assembleProviderDebug`

Debug APK outputs:
- `app/build/outputs/apk/customer/debug/app-customer-debug.apk`
- `app/build/outputs/apk/provider/debug/app-provider-debug.apk`

GitHub Actions builds and publishes both APKs as one artifact on pushes to `main` and Android pull requests. Signed release APKs and AABs are also built when the protected Android signing secrets are configured.

The debug APKs are installable for testing. A Play Store / production release still requires protected release signing, correct Firebase app registrations for both Android package IDs, and physical-device validation.
