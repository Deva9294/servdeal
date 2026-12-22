# ServDeal Phase 5 — Final Release & Production Readiness

## Goal
Prepare the existing ServDeal website for a controlled production release. This phase is a release gate, not a redesign or a replacement project. Preserve existing users, MongoDB data, APIs, Cloudinary uploads, PayU, Render services, original ServDeal branding, and the website-first priority. Native Android APK remains after the website passes release gates.

## Baseline carried forward
- Phase 1: #67 merged.
- Phase 2: #68 merged; canonical catalogue target is 85 services / 19 categories.
- Phase 3: #69 merged; support tickets, start/completion OTP APIs, review reporting/moderation.
- Phase 4: #70 merged; its actual CI and end-to-end behavior must be verified before release claims.
- PR #66 (PayU wallet credit/refund atomicity) is still open and is a release blocker until partial/full refund semantics, provider-decline refund coverage, idempotency/concurrency, rollback tests, and CI are corrected and reviewed.
- Issue #54 remains the master acceptance checklist. Do not mark items complete based only on a merged PR title.

## P5.1 Release-blocker triage
- Review every open PR and outstanding release issue against current main.
- Rebase stale PRs onto current main before considering merge.
- Resolve PR #66 refund correctness: partial vs full refund state, cumulative refunded amount, wallet/online portions, provider-decline refund, atomic/idempotent processing, concurrent retry and rollback tests.
- Confirm Phase 4 cancellation/reschedule/dispute work is actually implemented; distinguish documentation/planned work from working code.
- Do not merge failing or stale changes just to clear the queue.

## P5.2 Automated verification
- Backend syntax/build and API integration tests.
- Frontend lint and production build.
- Security/dependency audit for backend and frontend lockfiles (not only repository root).
- Regression tests for authentication/Google sign-in, role ownership, 85-service catalogue parity, provider pricing and 20 km matching, wallet-first split, PayU callbacks, refunds, booking OTPs, cancellation/reschedule, dispute/payout blocking, and customer failed-booking soft-delete.
- Verify duplicate requests/callbacks cannot double-charge, double-refund, double-credit, or duplicate lifecycle notifications.
- Record exact commit SHA and CI run URL/results. A green CI run does not replace live gateway or Render tests.

## P5.3 Staging / Render verification (requires authorized Render and sandbox access)
- Confirm frontend and backend services deploy the same intended main commit and use correct PORT binding.
- Verify frontend URL, backend /api/health, MongoDB connectivity/persistence, Cloudinary upload, and logs.
- Verify required environment-variable names and frontend/backend API origin configuration without printing secret values.
- Test Google sign-in with configured authorized origins.
- Test SMS start/completion OTP delivery and expiry/replay behavior.
- Test PayU sandbox top-up, booking advance and callbacks; never use live customer money for test cases.
- Test booking wallet split at wallet balances ₹0, ₹10, ₹200, and exact amount. Confirm server-side ledger, gateway amount, booking status and final balance.
- If external access or test credentials are unavailable, mark the gate BLOCKED / NOT VERIFIED; never infer success from code or CI.

## P5.4 End-to-end role and device acceptance
- Customer: registration/login, Google login, profile/session persistence, address, catalogue, provider profile, quote, booking, wallet/online payment, booking history, cancellation/reschedule, OTP, proof, receipt, review, support/dispute.
- Provider: registration/KYC, admin verification, full catalogue selection, service/labour/travel pricing, availability, accept/reject, arrival/start OTP, work proof/completion OTP, earnings and payout visibility.
- Worker, Employee, Employer, Admin: registration and role isolation, catalogue parity where applicable, protected routes, admin verification/booking/refund/dispute/catalogue controls, employee and hiring workflows.
- Mobile and desktop: responsive layout, navigation, loading/empty/error states, no broken routes, no profile/avatar loss, no horizontal overflow.
- Confirm live location is limited to accepted/active bookings with consent and privacy controls.

## P5.5 Release decision and rollback
- Publish a release checklist with PASS / FAIL / BLOCKED and evidence for every gate.
- Confirm backup/restore approach and rollback commit before production release; no destructive database reset.
- Deploy only after required CI and sandbox checks pass; verify health after deploy.
- Monitor logs, errors, booking/payment outcomes and support queue after release.
- Native Android APK work starts only after the website release gates pass.

## Release status rules
- PASS only with observable test evidence.
- FAIL when a test was run and failed.
- BLOCKED when required access, credentials, provider setup or external system is unavailable.
- NOT RUN when no test has been executed.
- A merged PR, green CI, or successful build alone does not mean production-ready.

## Non-goals and safety constraints
- No rewrite, no removal of existing working features, no destructive database migrations.
- Do not replace Render, MongoDB, Cloudinary or PayU.
- Do not expose secrets, commit .env files, fabricate wallet credits, or use live customer balances for tests.
- Do not claim production readiness until Render, SMS, PayU sandbox, persistence, and role/device acceptance are verified.
- Keep original ServDeal branding and copyright-safe UI.
