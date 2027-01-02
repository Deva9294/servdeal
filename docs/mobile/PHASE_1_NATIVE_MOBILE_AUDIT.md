# ServDeal Native Mobile — Phase 1 Repository & Contract Audit

Audit date: 2027-01-02  
Repository: `Deva9294/servdeal`  
Audited base: `3866947c763be131dc958702ca8e64d4976149f6`

## Executive decision

**Target stack: React Native + TypeScript, Expo Prebuild + EAS, Hermes, New Architecture.** Keep the existing Kotlin Android implementation intact while building the RN vNext apps in parallel. Do not replace or delete the existing `android/` project during migration.

Why RN over Flutter:
- Backend is Node.js ESM and web is React 19 + TypeScript. Zod schemas, generated OpenAPI types, API client, auth/session orchestration, pricing display models, error normalization, pagination, and domain helpers can be shared directly with RN.
- RN can share most non-visual application logic and contracts; expected reuse is approximately 65–80% of the shared *non-UI* layer. Flutter would share API schemas only through generated artifacts and would reimplement domain/UI logic in Dart (roughly 0–15% direct source sharing).
- RN supports native navigation, secure storage, Socket.IO, Firebase messaging, native maps, camera/media compression, and Android foreground location through config plugins/native modules. Worker background location must be validated on real Android devices and cannot rely on Expo Go.
- Expo Prebuild/EAS provides repeatable native projects and cloud builds while retaining the ability to add custom Kotlin/Swift modules. Bare React Native remains the escape hatch for worker foreground-service edge cases.
- 12-month maintenance is expected to be lower for RN because the existing team/repo already uses TypeScript and contracts can be shared. Flutter offers a more uniform rendering engine and strong background-location plugins, but adds a second language/toolchain and duplicate domain logic.

The current Android app is already native Kotlin/Jetpack Compose and contains customer/provider/worker product flavors, Retrofit, Android Keystore token encryption, Firebase messaging, and a Gradle APK workflow. This is a valuable legacy implementation, not a reason to duplicate the future mobile stack in Flutter. RN vNext must reach parity before any Kotlin retirement decision.

## Repository baseline

- Root is not a monorepo workspace yet: root `package.json` runs backend and frontend independently; no npm/pnpm/yarn workspaces.
- Backend: Express 4, Node ESM, Mongoose 9, MongoDB, JWT, cookie-parser, CORS, express-rate-limit, Socket.IO, Cloudinary, PayU/Razorpay/Stripe integrations, FCM delivery service.
- Web: Next.js 15.5, React 19, TypeScript, Axios, TanStack Query, Socket.IO client, Leaflet.
- Existing native Android: one Gradle project with `customer`, `provider`, and `worker` product flavors. Compose UI, Retrofit/OkHttp, Firebase Messaging, WorkManager and Keystore-backed encrypted access-token storage are present.
- Existing GitHub workflow builds three debug APKs and conditionally builds signed release APKs/AABs when signing secrets exist. Release minification/R8 is currently disabled in `android/app/build.gradle.kts`.
- Current production API base URL in Android BuildConfig is `https://servdeal-backend.onrender.com/api/v1/`.

## Backend route inventory

All routes are mounted under `/api/v1` through `backend/src/routes/index.js`:

| Route group | Existing surface | Mobile parity |
|---|---|---|
| auth | register, login, Google, phone OTP, email OTP, forgot/reset password, me, logout | Partial: token issuance and bearer authentication exist; no refresh-token rotation endpoint found |
| services | catalogue and service detail | Customer discovery |
| bookings | create/list/detail/tracking, accept/reject, arrive/start/complete, OTP send/verify, provider location, work photos | Customer + Pro core; Worker actor parity missing |
| providers | nearby/public profile, own profile/settings/availability/online, shop/current location, payouts | Pro + customer provider discovery |
| workers | nearby/public profile, hire requests, worker profile, applications, earnings, payouts, availability, documents | Worker profile/availability and customer hiring; assigned marketplace booking workflow incomplete |
| matching | worker job matches and customer/admin worker matching | Customer/Worker discovery; booking assignment contract needs review |
| payments | PayU callbacks, mobile checkout ticket, order/intent/verify/status, wallet and transactions | Customer checkout/status; mobile idempotency contract not established |
| notifications | list, register/remove device token, read | Push registration exists; delivery implementation needs modernization/reliability review |
| invoices | invoice routes | Customer invoice parity to map in Phase 2 |
| teams | team routes | Pro team/worker management |
| support/reviews/rebook | respective route groups | Customer post-booking and support |
| employer/jobs/training/tools | employment marketplace routes | Not part of initial three-app core; avoid scope bleed |

Additional route groups mounted: admin, chat, user, coupon, referral, deal-coins, badges, AI, worker-cards, refunds, warranties, cashback, leaderboard, enterprise, channels, blog, job-alerts, training and tools.

Controller inventory includes auth, booking, payment, provider/payout/profile, worker/payout/hire, service/skill, matching, team, notification, invoice, review, support, wallet, refund, rebook and related marketplace controllers.

## Existing DB model inventory

Core models confirmed in `backend/src/models`:
- Identity/security: User
- Marketplace catalogue: Service, Category, Skill, City, DynamicPricing
- Provider: Provider, ProviderProfile, ProviderAnalytics, ProviderPayout
- Worker: Worker, WorkerCard, WorkerHireRequest, WorkerPayout, WorkHistory
- Booking/payments: Booking, BookingOTP, Payment, PaymentLog, Wallet, WalletTransaction, Withdrawal, Refund
- Trust/aftercare: Review, Warranty, SupportTicket, Notification
- Team/enterprise/jobs: Team, Employer, JobPost, JobAlert, TrainingCourse, TrainingEnrollment, Tool, ToolRental
- Growth: Coupon, Cashback, ReferralReward, DealCoinTransaction, Badge, UserSubscription and related models.

No DB schema or migration was changed during Phase 1.

## Auth, RBAC and mobile readiness

Observed:
- `authController.sendTokens` issues both access and refresh JWTs and returns both in JSON while also setting an HttpOnly `token` cookie.
- `protect` middleware accepts bearer token and cookie token; `restrictTo(...roles)` enforces role checks.
- Auth routes expose register/login/Google/OTP/email OTP/me/logout. No refresh route was found in `authRoutes.js`; refresh-token rotation/revocation persistence therefore remains a Phase 2 gap to confirm and implement compatibly.
- Socket.IO accepts handshake auth token, Authorization bearer token, or cookie. Booking room membership checks customer/provider/admin ownership.
- Native Android currently encrypts access token using Android Keystore AES/GCM; RN will use Keychain/Keystore-backed storage and must never use AsyncStorage for secrets.
- CORS currently allows configured web origins and known ServDeal domains. Native HTTP clients normally send no browser Origin; verify API auth/rate limits and socket bearer handshake in device integration tests rather than widening CORS unnecessarily.
- Strict role checks exist on major provider/worker/booking routes, but route-by-route ownership checks and worker booking actions need a security review.

## Payments, pricing, realtime and media

- PayU is the primary current payment path; PayU mobile checkout-ticket and status APIs already exist. Razorpay and Stripe utilities are also present.
- Booking stores amount breakdowns, wallet/online split, payment statuses, PayU txn identifiers, OTP flags, provider location, ratings and work-photo URLs.
- Pricing source of truth is backend. `pricingService` has demand/supply/emergency multipliers; provider quote fields are stored separately. Payment service currently contains a commission helper defaulting to 15% unless overridden by environment. This must be reconciled against the currently approved ServDeal commission/GST/wallet settlement rules before any mobile UI calculation is added. Mobile apps must display server quotes and never independently calculate payable totals.
- Socket.IO supports authenticated user rooms, booking rooms and chat rooms; current events include notification/chat typing and booking membership. Event names/payload contracts need central documentation and typed client bindings.
- Push service writes in-app Notification rows, then uses a legacy FCM HTTP endpoint and a single `fcmToken` field. Device-token registration route exists. Move to Firebase Admin SDK with per-device token records, invalid-token cleanup, retries/outbox and APNs configuration in a backward-compatible phase.
- Booking media uses multipart upload; mobile should resize/compress images before upload and preserve original upload semantics.

## Per-app parity matrix

| Capability | Customer | Pro | Worker |
|---|---|---|---|
| Login / OTP / Google | Existing shared auth | Existing shared auth | Existing shared auth |
| Browse catalogue / providers | Existing services + nearby providers | Provider service catalogue | Worker skills/profile |
| Booking lifecycle | Create/list/track/cancel history | Receive/accept/reject/arrive/start/complete | **Gap:** no worker-as-assigned-booking actor endpoints confirmed |
| Live tracking | Booking tracking endpoint + Socket.IO | Provider location update + Socket.IO | **Gap:** worker-specific location/foreground tracking contract |
| Payment / wallet / invoice | Payment, wallet, status, invoice routes | Payouts, wallet/earnings | Worker payouts/earnings |
| Team / dispatch | Not applicable | Team routes + booking dispatch | **Gap:** assignment visibility and reassignment contract |
| OTP check-in | Customer sends OTP | Provider verifies/starts/completes | **Gap:** worker check-in actor and authorization |
| Media proof | Customer notes/attachments to verify | Work photo upload exists for provider | **Gap:** worker proof upload authorization/ownership |
| Availability / shift | Not applicable | Provider online/availability | Worker availability toggle exists; background shift location is not verified |
| Push / realtime | Device token + Socket.IO | Device token + Socket.IO | Device token + Socket.IO |
| Offline resilience | To implement client-side | To implement client-side | To implement durable queue with location-aware constraints |

## Phase 2 blockers / risks (no destructive action taken)

1. Add a backwards-compatible refresh endpoint with rotation, reuse detection, revocation and token-family persistence. Existing access/refresh JWT response shape must remain supported for web until web migration is explicitly approved.
2. Add idempotency for booking creation, payment intent/order creation, OTP/check-in transitions and proof uploads. Use a persisted idempotency record or unique request key; do not change existing booking/payment semantics without tests.
3. Reconcile commission/GST/wallet settlement source of truth. The checked-in helper default (15%) may differ from current business policy. Do not hardcode 2%/18% into mobile clients.
4. Add Worker-as-job-actor contracts: assigned jobs list/detail, accept/decline or acknowledgement, OTP check-in, start/complete, location updates, proof upload, and earnings ledger authorization. Preserve current provider booking endpoints.
5. Modernize FCM to Firebase Admin SDK and multi-device tokens with retries and invalid-token cleanup; add APNs only when iOS release is in scope.
6. Add typed event contracts for booking status/location, assignment, chat and notifications. Socket.IO bearer auth is already available.
7. Define pagination/error response conventions consistently; current route groups need endpoint-by-endpoint inspection before generating OpenAPI.
8. Validate Worker foreground service and background location on physical Android versions/OEM battery policies; user-visible persistent notification and runtime permissions are mandatory.

## Proposed monorepo target

```
apps/
  customer/        # React Native app, customer IA
  pro/             # React Native app, provider/dispatch IA
  worker/          # React Native app, field-work IA
packages/
  contracts/       # Zod DTOs + generated OpenAPI types
  api-client/      # Axios/fetch transport, bearer injection, refresh mutex,
                   # idempotency, retry/backoff, pagination
  shared/          # domain helpers, design tokens, storage interfaces
```

Keep `backend/`, `frontend/`, and legacy `android/` intact. Add workspace support only after lockfile/package-manager strategy is agreed in Phase 2. No database schema change is required to scaffold the client shells.

## Verification commands and manual QA

Current repo:
```bash
cd backend && npm ci && npm test && npm run build
cd ../frontend && npm ci && npm run build
cd ../android && gradle assembleCustomerDebug assembleProviderDebug assembleWorkerDebug
```

Mobile parity QA before production:
- Customer: OTP/Google login, service discovery, provider quote, booking create once under double tap/retry, PayU callback/status, wallet split, invoice, tracking, rating, rebook, support.
- Pro: login role isolation, catalogue/pricing edits, booking accept/reject, dispatch/team assignment, provider online/location, KYC, payout request/ledger.
- Worker: login role isolation, assigned-job inbox, shift on/off, foreground service survives screen lock, OTP check-in, navigation handoff, compressed proof upload, offline retry without duplicate completion, earnings/payout ledger.
- All apps: token expiry during concurrent requests, refresh mutex, logout/revocation, airplane mode, denied permissions, expired upload URLs, push token rotation, Socket.IO reconnect, accessibility font scaling, low-memory Android device and Android 13+ notification permissions.

## Phase 1 outcome

- Audit completed from repository source and current Git tree.
- Architecture selected: React Native + TypeScript with Expo Prebuild/EAS and native escape hatches.
- Existing Kotlin native app preserved as legacy reference and fallback.
- **Files changed:** this audit document only.
- **API/DB diffs:** none.
- **Destructive DB operations:** none.
- **Phase 2 may proceed without DB migration** for initial packages and client transport; refresh/idempotency persistence requires a separate backward-compatible migration proposal and explicit checkpoint before applying it.
