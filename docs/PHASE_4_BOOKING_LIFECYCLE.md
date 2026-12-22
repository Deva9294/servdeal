# ServDeal Phase 4 — Booking Lifecycle & Operations

## Goal
Turn the Phase 3 safety APIs into a complete customer/provider/admin workflow and make booking lifecycle changes auditable, predictable, and safe. Website-first; preserve existing users, MongoDB data, public APIs, Cloudinary files, PayU integration, Render deployment, and native Android work already in progress.

## Baseline
- Phase 3 (#69) is merged to `main` at `1f4076853346abb0387480256120f85781a5bea3`.
- Phase 3 added customer-issued service-start and completion OTP endpoints, work-photo evidence requirements, support tickets, and review reporting/moderation.
- The current customer booking-detail and provider-bookings screens still need end-to-end UI wiring for the new OTP endpoints; do not consider Phase 3 complete at the UI level until both roles can use them.
- Refund/payment changes are tracked separately in PR #66 (`fix/wallet-credit-and-refund-atomicity`). Do not duplicate or silently bypass that work. Phase 4 must integrate only after reviewing its final merged behavior.
- Existing failed/incomplete booking soft-delete is customer-history hiding only; never physically delete bookings or financial audit records.

## Work packages

### P4.1 Complete the Phase 3 booking UX
- Customer booking detail: request start OTP only after provider arrival; request completion OTP only while service is in progress; show delivery/error/resend states without exposing OTP in API responses.
- Provider booking screen: enter customer start OTP before starting work; enter completion OTP before completion; upload proof photos and show upload progress/errors.
- Keep OTP actions role-gated and booking-owner/assigned-provider scoped by the API.
- Add clear Hindi/English-ready status and retry messages; avoid displaying phone numbers or OTP in logs.

### P4.2 Cancellation and rescheduling policy
- Add one backend policy service; server-calculated fees/refund eligibility only.
- Customer may cancel only in eligible pre-work states; provider/admin cancellation uses separate reasons and audit metadata.
- In-progress/completed bookings cannot use normal cancellation; route safety/quality concerns to support/dispute.
- Rescheduling validates future time, provider service eligibility, availability, and collision before changing schedule.
- Store actor, reason, previous/new schedule, policy version, fee, and timestamps in an immutable lifecycle event/timeline.
- Prevent concurrent duplicate cancel/reschedule with conditional state transitions.
- Integrate refunds through the approved refund ledger path after PR #66; never credit wallet directly from cancellation logic.

### P4.3 Provider response timeout and reassignment
- Define a configurable acceptance window and deterministic expiry handling.
- Expired/rejected bookings must not remain bookable by the old provider.
- Re-match only verified, active, online providers who offer the service and satisfy distance/slot constraints.
- Notify customer/provider and preserve the full reassignment history.
- Never silently reassign after provider has started travelling or work.

### P4.4 Disputes and support operations
- Extend booking-linked tickets into a dispute workflow with evidence references, severity, SLA timestamps, and resolution outcomes.
- A disputed booking must block unsafe completion/payout transitions until an authorized admin resolves it.
- Resolution may approve a refund/partial refund through the refund service; enforce remaining refundable balance and idempotency.
- Admin actions require reason, actor, timestamp, and audit trail.

### P4.5 Notifications and customer receipts
- In-app notifications for accepted, declined, cancelled, rescheduled, reassigned, OTP, dispute, refund, and completion states.
- Keep notification creation idempotent where retries can occur.
- Booking receipt must show service, labour, travel, materials/add-ons, taxes/platform fees when applicable, wallet contribution, online payment, and outstanding balance; never invent tax or fee values.

## Required tests
- Customer/provider/admin ownership and role authorization for every lifecycle endpoint.
- OTP UI/API integration: wrong, expired, replayed, and valid start/completion codes.
- Cancel at each state boundary; active work cannot be cancelled through the normal path.
- Reschedule: past date, unavailable slot, same slot, provider mismatch, and concurrent requests.
- Duplicate requests and retries do not create duplicate refunds, wallet credits, notifications, or timeline transitions.
- Provider timeout/reassignment excludes unverified/offline/out-of-radius providers and preserves history.
- Dispute blocks completion and payout until resolved.
- Existing login, catalogue, pricing, wallet split, PayU callback, failed-booking soft-delete, and profile flows remain unchanged.
- Backend tests, frontend lint/build, security scan, and customer/provider/admin mobile + desktop smoke tests pass.

## Release gates
1. Review and merge PR #66 independently only after its CI and code review; Phase 4 must rebase on the resulting main before refund integration.
2. Complete P4.1 UI wiring before declaring Phase 3 customer/provider flows usable.
3. Implement policy and lifecycle transitions with conditional database updates and audit history.
4. CI green; no known failing checks or unresolved security blockers.
5. Render frontend/backend health and sandbox PayU/SMS flows are verified before claiming production readiness.

## Non-goals
- No database reset or destructive migration.
- No replacement of PayU, Cloudinary, MongoDB, or Render.
- No direct production customer balance edits or fake free-money promo paths.
- No claim of live SMS/payment/Render verification without an actual test.
- No copied Urban Company branding, assets, or proprietary UI.
