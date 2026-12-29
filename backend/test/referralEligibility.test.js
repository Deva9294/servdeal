import test from 'node:test';
import assert from 'node:assert/strict';
import { isBookingFullyPaidForReferral } from '../src/utils/referralEligibility.js';

const base = {
  status: 'completed',
  paymentStatus: 'paid',
  advancePaymentStatus: 'paid',
  estimatedAmount: 299,
  advanceAmount: 299,
  finalPaymentStatus: 'pending',
};

test('fully paid advance qualifies when it covers the entire booking amount', () => {
  assert.equal(isBookingFullyPaidForReferral(base), true);
});

test('booking with an outstanding balance does not qualify until final payment is paid', () => {
  assert.equal(isBookingFullyPaidForReferral({
    ...base, estimatedAmount: 399, advanceAmount: 299,
  }), false);
  assert.equal(isBookingFullyPaidForReferral({
    ...base, estimatedAmount: 399, advanceAmount: 299, finalPaymentStatus: 'paid',
  }), true);
});

test('cancelled, incomplete, or unpaid bookings never qualify', () => {
  assert.equal(isBookingFullyPaidForReferral({ ...base, status: 'cancelled' }), false);
  assert.equal(isBookingFullyPaidForReferral({ ...base, status: 'in_progress' }), false);
  assert.equal(isBookingFullyPaidForReferral({ ...base, paymentStatus: 'pending' }), false);
  assert.equal(isBookingFullyPaidForReferral({ ...base, advancePaymentStatus: 'failed' }), false);
});

test('invalid amounts do not qualify', () => {
  assert.equal(isBookingFullyPaidForReferral({ ...base, estimatedAmount: NaN }), false);
});
