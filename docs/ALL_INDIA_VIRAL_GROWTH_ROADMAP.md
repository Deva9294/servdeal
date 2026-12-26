# ServDeal — All-India Viral Growth & Product Roadmap

**Positioning:** India's Local Services Super App  
**Tagline:** Fixing Problems, Delivering Trust  
**Brand:** Orange #FF7A00 · Navy #0B1F4D · White  
**Primary strategy:** Viral growth, built on reliable transactions and repeat trust.

## Approved execution priority (authoritative)
This is the agreed implementation order. Follow it in sequence; do not jump to viral UI or campaigns while payment, wallet, matching, OTP, or admin foundations are unreliable.

1. **Real-world PayU-to-provider flow test:** validate customer checkout, PayU server-side verification, booking confirmation, provider dispatch/notification, and customer redirect/provider details end to end.
2. **Wallet-first payment and provider matching:** fix and test wallet-first split payments, atomic ledger entries, provider eligibility, service/pricing completeness, and nearby matching.
3. **OTP and Admin Authentication:** complete customer/provider OTP delivery and expiry, admin login/OTP, role authorization, and secure superadmin access.
4. **Referral + Deal Coins:** implement the referral/rewards backend, auditable ledger, fraud controls, admin configuration, and customer-facing UI.
5. **Provider Storefront + Shareable Links:** create public provider/service pages, share/deep links, locality-aware landing pages, and web/app fallbacks.
6. **Live Radar + TrustScore:** add map/list discovery, fresh provider availability, distance/ETA, transparent pricing, and an explainable trust score.
7. **Native Android feature parity:** implement all approved features in the native Android app, including notifications, deep links, GPS, payment return, and release testing.
8. **All-India SEO + city growth:** prepare technical/local SEO, city/locality landing pages, city launch readiness, referral campaigns, analytics, and scalable operations.

**Delivery rule:** each priority must pass its acceptance checks and regression suite before the next priority is treated as complete. Work may be prepared in parallel only when it does not risk the foundations or production data.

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

## Priority 1 — Real-world PayU-to-provider flow
1. Verify frontend/backend health, API connectivity, database connectivity, current deploys, and logs.
2. Run a real controlled customer booking: service selection → eligible provider within 20 km → itemized price → PayU checkout → server verification → paid booking → provider request/notification → customer success page with provider details.
3. Test pending, failed, duplicate and delayed callbacks, amount mismatch, refresh/back navigation, status polling, and idempotency.
4. Confirm no normal successful PayU booking requires manual admin reconciliation.
5. Do not use screenshots, client redirects, or client-side state as proof of payment. Only server-side PayU SUCCESS and exact amount match can settle.

## Priority 2 — Wallet-first payment and Provider Matching
1. Wallet balance is applied first; collect only the remaining amount through PayU. Example: ₹200 wallet + ₹299 booking = ₹99 online.
2. Make wallet debit, online payment, booking settlement, refunds, and ledger writes atomic/idempotent; prevent duplicate debit/credit.
3. Validate the single Master Catalogue across customer/provider/worker/employee/admin flows.
4. Match only active, eligible providers who offer the requested service, have complete service/labour/travel pricing, are within the configured 20 km radius, and are available.
5. Ensure provider accept/reject, customer booking state, cancellation, and refund states remain consistent.
6. Test no-provider, stale-location, incomplete-pricing, offline-provider, and concurrent-booking cases.

## Priority 3 — OTP and Admin Authentication
1. Close PR #153 only after CI and regression checks; test MSG91 expiry for 30-minute service-start and 60-minute completion OTP windows.
2. Verify customer and provider email/SMS OTP delivery, expiry, resend throttling, and recovery paths.
3. Verify admin login, OTP delivery, role-based access, session handling, and audit logs.
4. Verify whether the primary superadmin exists. If absent, run the guarded bootstrap only through the approved secure one-time backend procedure; never put passwords in source, logs, or chat.
5. Test unauthorized access, rate limits, account enumeration, and password/OTP recovery.

## Priority 4 — Referral + Deal Coins
1. Unique invite code/link with attribution and customer-facing referral UI.
2. Reward only after the referred user's first eligible completed and non-refunded booking.
3. Deal Coins ledger with auditable earning, redemption, expiry, caps, reversal on refund, and admin controls.
4. Fraud controls for self-referrals, duplicate identities/devices/payment instruments, abuse patterns, and suspicious bookings, with review/appeal handling.
5. Display clear reward terms, balances, history, eligibility, and redemption at checkout.
6. Measure completed first bookings from referred users, not installs or raw signups.

## Priority 5 — Provider Storefront and Shareable Links
1. Public provider storefront with verified identity/status, supported services, service area, transparent starting/itemized prices, availability, and genuine reviews.
2. Shareable provider and service URLs with deep links into the app and web fallback.
3. Locality-aware landing pages and rich social previews (Open Graph metadata).
4. Protect personal data: expose only provider-approved public profile fields; never expose KYC documents, private phone/email, or exact home address.
5. Track visits, shares, conversion to booking, and abuse/report events.

## Priority 6 — Live Radar and TrustScore
1. Nearby Service Radar with map/list toggle, eligible providers, distance, ETA, service radius, and transparent price.
2. Show live/available status only when location/presence is fresh and consented; provide manual location and list fallback.
3. TrustScore must be explainable and based on verified identity, completed jobs, on-time rate, valid reviews, disputes, and cancellations; never use opaque or discriminatory inputs.
4. Add Price Lock: itemized service/labour/travel charges and customer approval for any scope/price change.
5. Add optional before/after Work Proof with consent, secure storage, dispute evidence, and retention controls.
6. Add urgent booking only with clear emergency disclaimer, live availability check, explicit final price, and customer confirmation.

## Priority 7 — Native Android feature parity
1. Keep the app genuinely native; do not replace it with a WebView.
2. Implement and compare all approved website role/workflow features: PayU flow, wallet-first, matching, OTP/auth, referrals/coins, provider storefront/share links, Radar, TrustScore, reviews, chat, refunds, and admin controls where role-appropriate.
3. Configure production FCM only after Firebase app and server credentials are correctly provisioned; periodic sync is a fallback, not real-time push.
4. Test GPS, notifications, deep links, payment return, uploads, chat, refunds, accessibility, permissions, and all roles on physical Android devices.
5. Produce a release-signed APK/AAB using a protected keystore; debug APK is not a Play Store release.

## Priority 8 — All-India SEO and city growth
1. Technical SEO: crawlability, canonical URLs, sitemap, robots rules, metadata, structured data, page speed, mobile usability, and Search Console validation.
2. Create useful city/locality/service landing pages with unique local supply information; avoid doorway pages or fabricated provider listings.
3. Launch city-by-city only after active-provider coverage, customer support, dispute handling, and operational readiness meet defined thresholds.
4. Configure city/locality language, service availability, taxes, pricing rules, support, and operating hours.
5. Run transparent locality campaigns and referral programmes with controlled budgets and fraud monitoring.
6. Add analytics for acquisition, activation, referral conversion, completed bookings, retention, provider response time, and unit economics.
7. Load-test booking, search, maps, payment, and notification paths before major campaigns; scale infrastructure from measured demand.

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
