# Worker Nearby Discovery, GPS Approval & Hire Request

## Behaviour contract

Customer Find Worker returns only workers who satisfy all conditions:
- worker KYC verification is `verified`;
- worker GPS approval is `verified`;
- `availableForWork=true`;
- the worker has sent a live GPS heartbeat within the last five minutes;
- worker live location is within the customer's 20 km search radius;
- worker's configured travel radius is also respected (capped at 20 km);
- requested skill, when supplied, is active on the worker profile.

The API returns only a rounded approximate map point (two decimal places), not the worker's exact live or residential coordinates. Exact home address, KYC and bank data are never exposed by nearby search or public profile.

## Worker GPS lifecycle

1. Worker registers or taps Refresh current GPS. Coordinates are saved to `pendingLocation`, not published.
2. Worker is forced offline and `locationVerificationStatus=pending`.
3. Admin reviews the location from Admin → Workers and approves/rejects it independently of KYC.
4. On approval, the server promotes the submitted location into the verified base `location` and records reviewer/time.
5. Worker can go online only after both KYC and GPS approval.
6. While online, the Worker workspace sends `POST /api/v1/workers/location/heartbeat` once per minute.
7. After five minutes without heartbeat, the worker is automatically excluded from Find Worker even if the stored online toggle was not manually switched off.

The location displayed to customers is intentionally approximate; do not publish an exact residential pin.

## Request / accept flow

- Customer: `POST /api/v1/workers/hire-requests`
- Worker inbox: `GET /api/v1/workers/hire-requests/inbox`
- Worker response: `PATCH /api/v1/workers/hire-requests/:id/respond` with `accept` or `decline`
- Customer status: `GET /api/v1/workers/hire-requests/mine`
- Customer cancel: `PATCH /api/v1/workers/hire-requests/:id/cancel`

Creation revalidates the worker's KYC, GPS approval, online heartbeat, selected skill and 20 km distance on the server. An accepted hire request is the existing direct-worker engagement flow; it does not silently create a provider service booking or charge a payment.

## API changes

- Added `POST /workers/location/heartbeat` (worker role only).
- Added `PATCH /admin/workers/:id/location/review` (admin/superadmin only).
- Tightened `GET /workers/nearby` and `POST /workers/hire-requests` to require KYC + GPS verification + fresh online state and distance checks.
- Public worker profile now requires GPS approval and returns only approximate coordinates.
- Existing request/inbox/respond/customer-status endpoints retained.

## DB compatibility

Additive fields on the existing Worker document:
- `locationVerificationStatus`, `locationVerifiedAt`, `locationVerifiedBy`
- `pendingLocation`, `liveLocation`
- existing `location` remains the approved base location
- existing `lastOnlineAt` is now refreshed by heartbeat and used for stale-online expiry

No collection rename, destructive migration, existing booking/payment change or production data rewrite. Existing workers with an old `location` but no location-verification status will appear as GPS pending until an admin reviews and approves their saved coordinates once. This is an intentional fail-closed rollout.

New 2dsphere indexes are declared for pending/live locations; MongoDB may build these indexes on deployment depending on the backend's index configuration.

## Verification commands

```bash
npm ci --prefix backend
npm run build --prefix backend
npm test --prefix backend
npm ci --prefix frontend
npm run lint --prefix frontend
npm run build --prefix frontend
```

## Manual QA checklist

1. Register a new Worker. Confirm profile is offline and GPS is pending.
2. Admin opens Admin → Workers. Approve KYC and GPS independently.
3. Worker tries Go Online before GPS approval; API must return 403.
4. After both approvals, Worker goes online. Keep the Worker workspace open and verify heartbeat runs.
5. Customer searches with GPS: only verified + GPS-approved + online workers appear, maximum 20 km.
6. Confirm map shows customer pin and approximate green worker pins; exact coordinates/home address are not returned.
7. Stop the worker heartbeat for over five minutes; refresh customer results and confirm worker disappears.
8. Customer sends a hire request; worker inbox shows it and can accept/decline.
9. Customer My Worker Requests reflects the response and reveals worker contact only after acceptance.
10. Change worker GPS; worker is forced offline and location becomes pending until admin re-approves.
11. Verify provider bookings, PayU, customer login and admin booking/payout workflows remain unchanged.
