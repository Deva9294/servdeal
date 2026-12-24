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


import { getRefundedPaymentStageUpdates } from '../src/controllers/refundController.js';

test('refund stage flags advance as refunded only after the full advance is returned', () => {
  const booking = {
    finalAmount: 299,
    walletPaidAmount: 200,
    onlinePaidAmount: 0,
    finalPaymentStatus: 'paid',
  };
  assert.deepEqual(getRefundedPaymentStageUpdates(booking, 199), {});
  assert.deepEqual(getRefundedPaymentStageUpdates(booking, 200), {
    advancePaymentStatus: 'refunded',
    paymentStatus: 'refunded',
  });
});

test('refund stage flags mark final payment refunded only after all collected funds are returned', () => {
  const booking = {
    finalAmount: 299,
    walletPaidAmount: 200,
    onlinePaidAmount: 0,
    finalPaymentStatus: 'paid',
  };
  assert.deepEqual(getRefundedPaymentStageUpdates(booking, 298), {
    advancePaymentStatus: 'refunded',
    paymentStatus: 'refunded',
  });
  assert.deepEqual(getRefundedPaymentStageUpdates(booking, 299), {
    advancePaymentStatus: 'refunded',
    paymentStatus: 'refunded',
    finalPaymentStatus: 'refunded',
  });
});
