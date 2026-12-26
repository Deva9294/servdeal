# ServDeal — All-India Viral Growth & Product Roadmap

**Positioning:** India's Local Services Super App  
**Tagline:** Fixing Problems, Delivering Trust  
**Brand:** Orange #FF7A00 · Navy #0B1F4D · White  
**Primary strategy:** Viral growth, built on reliable transactions and repeat trust.

## Non-negotiable preservation rules
- Preserve the existing production MongoDB data, users, roles, bookings, wallet ledgers, provider records, APIs, PayU credentials/configuration, Cloudinary uploads, and Render services.
- Do not reset, reseed, truncate, or migrate production data as part of feature work.
- Do not mark a payment successful from a client redirect, screenshot, or client-side flag. Only verified PayU server-to-server SUCCESS with an exact amount match can settle a booking.
- Keep wallet debits, refunds, provider earnings, and payout releases transactional and idempotent.
- Build changes on feature branches, run CI/build/tests, review diffs, then merge and verify deployment. Never deploy unreviewed work to production.

## Current verified repository/deployment snapshot (2026-12-26)
- Repository: Deva9294/servdeal; default branch: main.
- Render production services exist and are configured for automatic deploys from main:
  - Frontend: servdeal-frontend, rootDir frontend, URL https://servdeal-frontend.onrender.com
  - Backend: servdeal-backend, rootDir backend, health check /api/v1/health, URL https://servdeal-backend.onrender.com
- PR #160 is merged: authenticated server-side PayU payment verification, exact amount validation, booking reconciliation, and provider dispatch after verified success.
- PR #161 is merged: dedicated payment-status rate limiting and slower polling that stops on terminal payment state.
- PR #153 remains open: align MSG91 booking OTP expiry with 30-minute service-start and 60-minute completion OTP windows. Merge only after CI and review pass.
- PR #146 is merged, but its one-time Primary Super Admin bootstrap script was not executed against production MongoDB in the last verified status. Do not assume the account exists until login is tested.
- Native Android app work is in main through PRs #154–159, including native role workspaces, auth/profile, provider catalogue/pricing, wallet, notifications, refunds, reviews, chat, and version 1.2.0. Physical-device and release-signing checks remain release gates; full feature parity and real-time FCM are not yet established.

## Phase 0 — Production reliability gate (P0)
1. Verify frontend and backend health, current production deploys, API connectivity, database connectivity, and error logs.
2. End-to-end test customer booking: service selection → provider eligibility within 20 km → price breakdown → PayU checkout → server verification → booking paid → provider notification/request → customer success page with provider details.
3. Test pending, failed, duplicate callback, delayed callback, amount mismatch, refresh/back-button, and payment-status polling cases.
4. Verify wallet-first split payment and ledger atomicity; no double debit or double credit.
5. Verify provider acceptance/rejection, start OTP, completion OTP, refund request/approval, payout request/release with actual UTR.
6. Close PR #153 after CI and regression checks; test SMS delivery and TTL on the configured provider.
7. Verify admin login and OTP delivery; execute the guarded superadmin bootstrap only through the approved secure one-time backend procedure if the account is still absent.
**Exit gate:** no manual admin payment reconciliation for normal successful PayU bookings; no critical booking/payment/wallet regression.

## Phase 1 — Viral foundation (P1)
1. Referral engine: unique invite code/link, attribution, fraud controls, reward only after the referred user's first eligible completed and non-refunded booking.
2. Deal Coins / rewards ledger: auditable earning, redemption, expiry, caps, reversals on refund, and admin controls.
3. Shareable provider/service cards: deep links to service/provider pages, locality-aware landing, app/web fallback, Open Graph metadata.
4. Locality campaigns: neighbourhood launch pages, invite milestones, limited campaign budgets, transparent terms, anti-spam limits.
5. Reviews and recommendations: only verified completed bookings can create a service review; report/moderation flow.
6. Re-engagement: consent-based push/email/SMS for booking updates, saved services, abandoned checkout, and referral milestones; frequency caps and opt-out.
**North-star metric:** completed first bookings from referred users, not installs or raw signups.

## Phase 2 — Differentiated customer experience (P2)
1. Nearby Service Radar: map/list toggle, verified available providers, distance, ETA, service radius, transparent price; show live status only when presence is fresh.
2. TrustScore: explainable score based on verified identity, completed jobs, on-time rate, valid reviews, disputes, and cancellations; never use opaque or discriminatory inputs.
3. Price Lock: itemized service/labour/travel charges, provider acceptance, customer approval for any scope/price change.
4. Work Proof: optional before/after media with consent, secure storage, dispute evidence and retention policy.
5. One-tap urgent booking: clear emergency disclaimer, availability check, explicit final price and confirmation.
6. Hindi-first voice/AI service discovery only after catalogue, location, pricing, and provider matching APIs are reliable; AI must not book or charge without customer confirmation.

## Phase 3 — Provider growth and retention (P3)
1. Provider onboarding checklist, KYC status, service catalogue, service/labour/travel pricing, radius and availability.
2. Earnings dashboard: completed jobs, pending settlement, payout history, fees and downloadable statements.
3. Provider growth tools: shareable storefront, repeat-customer offers, availability calendar, service-area insights.
4. Quality coaching and dispute resolution; clear policy and appeal path.
5. Referral programme for providers with rewards only after verified active onboarding and completed jobs.

## Phase 4 — All-India scale (P4)
1. Launch city-by-city with supply readiness; do not open a city until minimum active-provider coverage and support capacity are met.
2. Locality/city configuration for language, service availability, taxes, pricing rules, support and operational hours.
3. Add more service categories through one Master Catalogue; avoid duplicated category lists across customer/provider/worker/admin apps.
4. Observability: payment reconciliation dashboard, booking funnel, provider response time, crash/error monitoring, alerting and audit logs.
5. Scale infrastructure based on measured traffic; load-test booking, search, map and payment endpoints before major campaigns.

## Phase 5 — Native Android parity and release
1. Keep the app genuinely native; do not replace it with a WebView.
2. Compare every website role/workflow against Android screens and API coverage.
3. Configure production FCM only after Firebase app and server credentials are correctly provisioned; periodic sync is a fallback, not real-time push.
4. Test GPS, notifications, deep links, payment return, uploads, chat, refunds and all roles on physical Android devices.
5. Produce a release-signed APK/AAB using a protected keystore; debug APK is not a Play Store release.

## Viral launch loop
Discover a useful local service → complete a trusted booking → customer shares provider/service/referral link → friend completes first booking → both receive eligible reward → provider gains repeat customers.

## KPI dashboard
- Activation: signup-to-first-search and signup-to-first-booking conversion.
- Viral: referral share rate, referred signup rate, referred first-booking rate, referral fraud rate.
- Marketplace: provider response time, request acceptance rate, fill rate, cancellation rate, completed bookings.
- Trust: verified-provider share, dispute rate, repeat-booking rate, valid-review rate.
- Economics: contribution margin per completed booking, reward cost per incremental completed booking, refund and chargeback rate.
- Reliability: payment verification success, duplicate settlement count (target zero), booking API error rate, crash-free sessions.

## Definition of done
A feature is not complete because its screen exists. It is complete only when API + database rules + authorization + loading/empty/error states + tests + admin controls + analytics + web/native behavior + production verification all work together.
