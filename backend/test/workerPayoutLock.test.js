import test from 'node:test';
import assert from 'node:assert/strict';
import { workerPayoutRequestFilter, workerPayoutFinalizeFilter } from '../src/utils/workerPayoutLock.js';

test('payout request update requires enough balance and an unlocked wallet', () => {
  assert.deepEqual(workerPayoutRequestFilter('wallet-1', 125), {
    _id: 'wallet-1',
    balance: { $gte: 125 },
    $or: [
      { workerPayoutPendingId: null },
      { workerPayoutPendingId: { $exists: false } },
    ],
  });
});

test('payout finalization is tied to its own pending payout lock', () => {
  assert.deepEqual(workerPayoutFinalizeFilter('wallet-1', 'SDWK-123', 125), {
    _id: 'wallet-1',
    pendingBalance: { $gte: 125 },
    $or: [
      { workerPayoutPendingId: 'SDWK-123' },
      { workerPayoutPendingId: null },
      { workerPayoutPendingId: { $exists: false } },
    ],
  });
});
