import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldRestoreDealCoinsAfterRefund } from '../src/controllers/refundController.js';

test('partial refund does not restore redeemed Deal Coins before the advance is fully refunded', () => {
  assert.equal(shouldRestoreDealCoinsAfterRefund({
    advancePaymentStatus: 'paid',
    paymentStatus: 'paid',
  }), false);
});

test('full advance refund restores redeemed Deal Coins', () => {
  assert.equal(shouldRestoreDealCoinsAfterRefund({
    advancePaymentStatus: 'refunded',
    paymentStatus: 'refunded',
  }), true);
});

test('missing booking never triggers Deal Coins restoration', () => {
  assert.equal(shouldRestoreDealCoinsAfterRefund(null), false);
});
