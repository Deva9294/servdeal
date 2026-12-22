import test from 'node:test';
import assert from 'node:assert/strict';
import Booking from '../src/models/Booking.js';
import Refund from '../src/models/Refund.js';
import { getCollectedBreakdown, getRefundedPaymentStageUpdates } from '../src/controllers/refundController.js';

const id = '507f1f77bcf86cd799439011';

test('booking tracks reserved and completed refund totals', () => {
  const booking = new Booking({
    customer: id,
    service: '507f1f77bcf86cd799439012',
    category: 'Test service',
    scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
  });
  assert.equal(booking.refundReservedAmount, 0);
  assert.equal(booking.refundedAmount, 0);
  assert.equal(booking.validateSync(), undefined);
});

test('booking accepts refunded status for each payment stage', () => {
  const booking = new Booking({
    customer: id,
    service: '507f1f77bcf86cd799439012',
    category: 'Test service',
    scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
    paymentStatus: 'refunded',
    advancePaymentStatus: 'refunded',
    finalPaymentStatus: 'refunded',
  });
  assert.equal(booking.validateSync(), undefined);
});

test('refund amount must be non-negative and required', () => {
  const refund = new Refund({
    user: id,
    booking: '507f1f77bcf86cd799439012',
    amount: -1,
    reason: 'Test',
  });
  assert.ok(refund.validateSync());
});

test('partial refund leaves advance and final payment stages unchanged', () => {
  const booking = { walletPaidAmount: 80, onlinePaidAmount: 120, advanceAmount: 200, finalAmount: 500, advancePaymentStatus: 'paid', paymentStatus: 'paid', finalPaymentStatus: 'paid' };
  assert.deepEqual(getCollectedBreakdown(booking), { advancePaid: 200, finalPaid: 300, totalPaid: 500 });
  assert.deepEqual(getRefundedPaymentStageUpdates(booking, 75), {});
});

test('refunding the full advance marks only the advance stage refunded', () => {
  const booking = { walletPaidAmount: 80, onlinePaidAmount: 120, advanceAmount: 200, finalAmount: 500 };
  assert.deepEqual(getRefundedPaymentStageUpdates(booking, 200), { advancePaymentStatus: 'refunded', paymentStatus: 'refunded' });
});

test('refunding the remaining amount marks the final stage refunded too', () => {
  const booking = { walletPaidAmount: 80, onlinePaidAmount: 120, advanceAmount: 200, finalAmount: 500, finalPaymentStatus: 'paid' };
  assert.deepEqual(getRefundedPaymentStageUpdates(booking, 500), { advancePaymentStatus: 'refunded', paymentStatus: 'refunded', finalPaymentStatus: 'refunded' });
});

test('partial final-stage refund does not mark final payment fully refunded', () => {
  const booking = { walletPaidAmount: 80, onlinePaidAmount: 120, advanceAmount: 200, finalAmount: 500, finalPaymentStatus: 'paid' };
  assert.deepEqual(getRefundedPaymentStageUpdates(booking, 499.99), { advancePaymentStatus: 'refunded', paymentStatus: 'refunded' });
});