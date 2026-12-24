import test from 'node:test';
import assert from 'node:assert/strict';
import { getCollectedBreakdown } from '../src/controllers/refundController.js';

test('refund collection breakdown uses actual advance collection for remaining balance', () => {
  const result = getCollectedBreakdown({
    finalAmount: 299,
    advanceAmount: 0,
    walletPaidAmount: 299,
    onlinePaidAmount: 0,
    finalPaymentStatus: 'paid',
  });
  assert.deepEqual(result, { advancePaid: 299, finalPaid: 0, totalPaid: 299 });
});

test('refund collection breakdown supports legacy paid advance records', () => {
  const result = getCollectedBreakdown({
    estimatedAmount: 299,
    advanceAmount: 200,
    paymentStatus: 'paid',
    walletPaidAmount: 0,
    onlinePaidAmount: 0,
    finalPaymentStatus: 'paid',
  });
  assert.deepEqual(result, { advancePaid: 200, finalPaid: 99, totalPaid: 299 });
});

test('refund collection breakdown never counts more than booking total', () => {
  const result = getCollectedBreakdown({
    finalAmount: 299,
    advanceAmount: 350,
    walletPaidAmount: 350,
    onlinePaidAmount: 0,
    finalPaymentStatus: 'paid',
  });
  assert.deepEqual(result, { advancePaid: 299, finalPaid: 0, totalPaid: 299 });
});
