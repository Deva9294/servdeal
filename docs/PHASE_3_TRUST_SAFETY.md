# ServDeal Phase 3 — Trust & Safety

## Goal
Make the marketplace safer for customers and providers without breaking existing accounts, bookings, payment records, APIs, or the Render deployment.

This phase builds on the current `main` branch after Phase 1 (#67) and Phase 2 (#68). It is a website-first release; native Android work remains a later release track.

## Existing repository facts at phase start
- Phase 1 authentication/API hardening PR #67 is merged.
- Phase 2 canonical 85-service / 19-category catalogue PR #68 is merged.
- Provider public profile and service quote work are already in main (PRs #61 and #65).
- Customer soft-delete for eligible failed/incomplete bookings is already in main; it must remain a soft removal and preserve financial/audit records.
- Refund hardening PR #66 is open and requires review plus CI; do not assume it is merged or that live PayU has been tested.
- A dedicated employee route/API, payout reconciliation, and full PayU + wallet E2E remain release blockers from the latest audit comment on issue #54.
- Existing branch `feat/admin-provider-kyc-review` indicates prior KYC work; inspect and reuse it rather than duplicating or overwriting it.

## Work packages

### P3.1 Provider identity and service verification
- Review existing Provider KYC fields, upload flow, and `feat/admin-provider-kyc-review`.
- Enforce private document storage/access; never expose KYC IDs, bank details, or document URLs from public provider profile APIs.
- Admin-only approve / reject / request-resubmission actions with reason, actor, timestamp, and audit trail.
- Provider can see verification state and resubmission reason.
- Only approved + active providers can appear as bookable; preserve existing service activation and availability rules.

### P3.2 Booking proof and verified reviews
- Customer OTP is required before a provider can start work.
- Capture before/after evidence using existing Cloudinary integration with access checks.
- Completion requires provider proof and customer confirmation or a documented dispute/timeout policy.
- Only the customer who owns a completed booking can submit one review for it.
- Prevent duplicate, self, unrelated-booking, and pre-completion reviews.
- Provider response and report/flag flow; admin moderation and audit history.

### P3.3 Cancellation and rescheduling
- Define role-aware cancellation rules and time windows in one shared policy service.
- Record cancellation reason, actor, timestamp, booking state, fee and refund calculation.
- Prevent client-side fee/refund calculation from being authoritative.
- Admin override requires reason and audit log.
- Keep active/in-progress bookings out of the failed-booking soft-delete path.

### P3.4 Complaints and disputes
- Customer and provider can open a ticket only for a booking they are authorized to access.
- Ticket includes category, description, evidence, status, priority/SLA timestamps and resolution.
- Support replies and status changes are auditable.
- A dispute freezes unsafe completion/payout transitions until resolved.
- Resolution links to the refund ledger; never create a second refund for the same refundable amount.

### P3.5 Refund and payment safety
- Review and integrate PR #66 only after validating partial/full refund semantics, atomic ledger updates, ownership, concurrency and retries.
- PayU callback signature verification and duplicate callback protection remain mandatory.
- Wallet balances are ledger-authoritative; pending/failed entries must not inflate spendable balance.
- Refund only confirmed paid amounts, capped by the remaining refundable amount.
- Reconcile wallet and PayU portions separately; never claim a live gateway test without a real sandbox result.

## Required regression and acceptance tests
- Existing users can log in; existing roles and sessions are preserved.
- Public provider profile responses exclude private KYC and financial fields.
- Unverified, inactive, offline, or out-of-radius providers cannot be booked.
- Only booking owner can access booking evidence, cancel, dispute, or review.
- Reviews are rejected for non-completed bookings and duplicate submissions.
- OTP is required before start; invalid/replayed OTP is rejected.
- Cancellation fee/refund is consistent across API and UI for each policy window.
- Disputes block completion/payout where applicable; only authorized staff can resolve.
- Repeated refund requests and repeated PayU callbacks do not double-credit.
- Partial refunds never exceed confirmed paid amount and reconcile wallet/online portions.
- Existing failed/incomplete booking soft-delete behavior remains intact and financial records remain immutable.
- Backend tests, frontend lint/build, security checks, and mobile/desktop route smoke tests pass.

## Release gates
1. Implement in small, reviewable commits on this branch; do not alter production data.
2. Merge/reconcile PR #66 deliberately; do not duplicate its refund changes.
3. CI must be green and code review must verify authorization, privacy, and idempotency.
4. Deploy to Render only after merge and verify frontend/backend health, MongoDB persistence and Cloudinary access.
5. Run sandbox booking/refund tests and record evidence. Production-ready status is not granted from CI alone.

## Explicit non-goals
- No database reset or destructive migration.
- No replacement of PayU, MongoDB, Cloudinary, or Render.
- No public/unlimited free-money promo codes.
- No removal of working features or changes to existing user/payment records.
- Do not start final Android APK packaging as part of this website-first phase.
