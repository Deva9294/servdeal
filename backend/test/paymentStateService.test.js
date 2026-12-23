import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canTransitionPayuPayment,
  getBookingPaymentFailurePatch,
} from '../src/services/paymentStateService.js';

test('advance payment failure marks the advance and overall payment as failed', () => {
  assert.deepEqual(getBookingPaymentFailurePatch('advance'), {
    paymentStatus: 'failed',
    advancePaymentStatus: 'failed',
  });
});

test('final payment failure changes only the final payment stage', () => {
  assert.deepEqual(getBookingPaymentFailurePatch('final'), {
    finalPaymentStatus: 'failed',
  });
});

test('non-booking payment stages do not mutate booking payment state', () => {
  assert.equal(getBookingPaymentFailurePatch('wallet'), null);
  assert.equal(getBookingPaymentFailurePatch(undefined), null);
});

test('a paid or refunded PayU payment cannot be overwritten by a late failure', () => {
  assert.equal(canTransitionPayuPayment('created', 'failed'), true);
  assert.equal(canTransitionPayuPayment('failed', 'failed'), true);
  assert.equal(canTransitionPayuPayment('created', 'paid'), true);
  assert.equal(canTransitionPayuPayment('failed', 'paid'), true);
  assert.equal(canTransitionPayuPayment('paid', 'failed'), false);
  assert.equal(canTransitionPayuPayment('refunded', 'failed'), false);
  assert.equal(canTransitionPayuPayment('refunded', 'paid'), false);
});
