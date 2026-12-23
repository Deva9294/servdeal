# ServDeal Phase 6 — Native Android Production Parity & Field Operations

## Entry criteria
Phase 6 implementation must not start against an unverified release candidate. Phase 5 must first close all website release gates:
- Refund correctness: partial/full accounting, atomic reservation, source-scoped idempotency, provider-decline and failed-payment paths, Wallet/User balance parity, rollback and concurrency tests.
- Dependency security: backend and frontend high/critical audit findings remediated without `npm audit fix --force`; fresh lockfiles, audit reports and CI green.
- PayU: callback processor compatibility, signature verification, duplicate/retry handling and successful sandbox top-up/booking/refund evidence.
- Render: frontend/backend health, MongoDB replica-set transactions, Cloudinary upload, SMS/OTP and Google auth configuration verified in staging/production with authorized test accounts.
- Full website E2E: customer → wallet/PayU → provider accept → start OTP → active tracking → completion proof/OTP → invoice/review → payout/reconciliation.
- Responsive acceptance across Customer, Provider, Worker, Employee, Employer and Admin; 85-service catalogue parity and provider pricing/matching.
- Rollback, backup and monitoring notes approved. Do not mark a gate PASS without attached evidence.

## Phase 6 goal
Deliver a production-grade native Android application that uses the existing ServDeal backend and preserves website behavior. This is not a WebView wrapper or a separate business-logic implementation.

## Work packages

### P6.1 — Android foundation and release configuration
- Audit the current Android project, Gradle/AGP/Kotlin compatibility, package ID, signing configuration and CI workflow.
- Define dev/staging/production API environments without embedding secrets.
- Add crash reporting hooks, structured diagnostics and version/build metadata.
- Keep Android builds reproducible in GitHub Actions; publish debug artifacts for QA and signed release artifacts only through protected secrets.

### P6.2 — Authentication, role routing and session safety
- Implement Customer, Provider and supported Worker/Employee/Employer role sign-in and registration flows against existing backend contracts.
- Support Google sign-in with backend ID-token verification; preserve password/OTP flows.
- Securely persist/refresh sessions, handle expiry/logout/account switching, and never store access tokens in plaintext.
- Enforce backend authorization; hiding a screen is not an authorization boundary.

### P6.3 — Customer booking parity
- Native service catalogue from the canonical 85-service API, search/category filters and service detail.
- Verified nearby provider list/profile with service eligibility, availability, distance and transparent service/labour/travel/add-on estimate.
- Address/location permission handling with explicit consent and graceful manual-location fallback.
- Wallet-first split display and PayU handoff using the existing backend contract; no client-side payment-success assumptions.
- Booking history, cancellation eligibility, support/dispute, receipts and invoice downloads.

### P6.4 — Provider operations
- Provider profile, KYC status and service selection/pricing controls sourced from backend.
- Availability/calendar, incoming requests, accept/reject, safe state transitions and booking details.
- Start OTP verification, navigation/deep-link handoff, active-job location sharing only for accepted/active bookings, and completion proof/OTP.
- Earnings, wallet/ledger, payout status and notifications.

### P6.5 — Shared experience and reliability
- Push notification registration and backend token lifecycle; in-app notification/history fallback.
- Hindi/English localization, accessible controls, responsive layouts, loading/empty/error/offline states.
- Deep links for bookings, payment return and support tickets; idempotent handling of repeated intents.
- Image upload compression/retry for KYC and completion proof, with private media access controls.
- Do not expose KYC, bank or private profile fields in public endpoints or app logs.

### P6.6 — QA, security and release
- Unit tests for view models/domain mapping and API contract tests against staging.
- Device tests for Android 10+ where supported, low-memory devices, permission denial, network loss/retry, app kill/restart and session expiry.
- End-to-end test: install → login → discover provider → quote → wallet/PayU → booking → provider accept → start OTP → tracking → completion → receipt/review.
- Verify duplicate callbacks/deep links cannot double-charge, double-book, double-refund or duplicate completion.
- Verify APK/AAB signing, Play policy/privacy disclosures, data safety declarations and staged rollout/rollback.
- Publish APK/AAB only after release approval and evidence review.

## Non-goals / guardrails
- No WebView-only application.
- No new payment gateway or duplicate wallet/refund logic in Android.
- No destructive database reset, production test credits, real customer charges or direct production data edits.
- All financial, booking, pricing and authorization decisions remain server-authoritative.
- Preserve the existing Render deployment, MongoDB data, Cloudinary storage, PayU integration, APIs and user accounts.
- Do not claim device, Play Store, Render or payment tests passed unless executed and recorded.

## Acceptance criteria
- All required roles can authenticate and retain sessions safely.
- Catalogue, provider eligibility, price breakdown and booking states match the website/backend.
- Wallet/PayU amounts and refunds match server ledger exactly.
- Provider start/completion OTP and evidence workflows work end-to-end.
- No critical/high security findings remain in app dependencies or release configuration.
- CI, automated tests and staging device E2E pass; signed release artifact is reproducible.
