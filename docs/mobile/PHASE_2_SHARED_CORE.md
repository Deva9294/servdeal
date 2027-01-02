# ServDeal Native Mobile — Phase 2 Shared Core (Foundation)

This is the first implementation slice of Phase 2. It establishes shared runtime contracts and a platform-neutral transport. Backend token rotation and idempotency persistence are intentionally not claimed complete.

## Packages created

- `packages/contracts`: Zod schemas and inferred TypeScript DTOs for roles, auth tokens, API errors, pagination, booking status, server-authored provider quotes and device registration.
- `packages/shared`: ServDeal brand tokens, role-specific navigation map, secure-session storage interface and offline-command queue interface.
- `packages/api-client`: bearer injection, one shared refresh promise for concurrent 401 responses, idempotency header support, retry/backoff for safe or idempotency-keyed requests, timeout/abort handling, normalized API errors and paginated collection helper.

## Build order

Local install/build is deliberately explicit while the repository transitions to npm workspaces:

```bash
npm install --no-audit --no-fund --prefix packages/contracts
npm run build --prefix packages/contracts
npm install --no-audit --no-fund --prefix packages/shared
npm run build --prefix packages/shared
npm install --no-audit --no-fund --prefix packages/api-client
npm run build --prefix packages/api-client
npm test --prefix packages/api-client
```

The GitHub Actions workflow `mobile-shared-core.yml` runs the same package build/test sequence.

## Important integration boundary

The API client accepts an injected `refreshSession` callback. The current backend returns access + refresh tokens from login but has no refresh route in `authRoutes.js`. Therefore apps must not silently assume refresh works until Phase 2 backend work adds a backward-compatible rotating refresh endpoint and persistence. Web cookie auth remains untouched.

No business totals are computed in shared/mobile code. Provider quotes are server-authored DTOs. The checked-in payment helper's 15% fallback needs reconciliation against the business rule before any shared pricing calculator is added.

## API / DB diff

- No backend endpoint changed.
- No MongoDB model or collection changed.
- No existing web/mobile endpoint was removed or renamed.
- No destructive operation.

## Verification

Run the commands above. Automated tests verify that concurrent 401s call the injected refresh handler once and that a caller-supplied idempotency key is forwarded on mutations.

Manual QA after backend refresh endpoint exists:
1. Expire access token with a valid refresh token; concurrent API calls should refresh once.
2. Revoke/expire refresh token; session store should be cleared.
3. Retry a POST only when it carries the same idempotency key.
4. Verify GET retries on transient network/5xx responses and never retries non-idempotent POST without a key.
5. Confirm quote totals shown by each app match backend response; client must not calculate commission/GST/wallet split.

## Remaining Phase 2 work

- Add backward-compatible rotating refresh endpoint and refresh-token family/revocation persistence.
- Add idempotency persistence and guarded adoption to booking/payment/check-in endpoints.
- Modernize FCM delivery and multi-device registration.
- Publish endpoint-specific OpenAPI contracts and typed Socket.IO event payloads.
- Add integration tests against existing Mongo models without altering production data.
