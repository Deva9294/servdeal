import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateProviderNetEarning,
  getBookingCollectedAmount,
} from '../src/services/providerEarningsService.js';

test('provider net earning deducts 2% commission and 18% GST on commission only', () => {
  assert.deepEqual(calculateProviderNetEarning(299), {
    grossCollected: 299,
    refundedAmount: 0,
    netCollected: 299,
    commissionRate: 0.02,
    platformCommission: 5.98,
    gstRateOnCommission: 0.18,
    gstOnCommission: 1.08,
    totalPlatformDeduction: 7.06,
    providerPayable: 291.94,
  });
});

test('provider earning calculation accounts for refunds before commission', () => {
  const result = calculateProviderNetEarning(500, 100);
  assert.equal(result.netCollected, 400);
  assert.equal(result.platformCommission, 8);
  assert.equal(result.gstOnCommission, 1.44);
  assert.equal(result.providerPayable, 390.56);
});

test('invalid earning inputs are rejected rather than silently credited', () => {
  assert.throws(() => calculateProviderNetEarning(100, 101), /Invalid provider earning/);
  assert.throws(() => calculateProviderNetEarning(100, 0, 1.1, 0.18), /Invalid provider earning/);
});

test('advance collection includes wallet and online amounts without exceeding booking total', () => {
  assert.deepEqual(getBookingCollectedAmount({
    finalAmount: 299,
    advanceAmount: 150,
    walletPaidAmount: 100,
    onlinePaidAmount: 50,
    advancePaymentStatus: 'paid',
    finalPaymentStatus: 'unpaid',
  }), { total: 299, advance: 150, final: 0, collected: 150 });
});

test('final payment adds only the outstanding amount after the committed advance', () => {
  assert.deepEqual(getBookingCollectedAmount({
    finalAmount: 299,
    advanceAmount: 100,
    walletPaidAmount: 40,
    onlinePaidAmount: 60,
    advancePaymentStatus: 'paid',
    finalPaymentStatus: 'paid',
  }), { total: 299, advance: 100, final: 199, collected: 299 });
});

test('legacy paid advance falls back to the recorded advance amount', () => {
  assert.deepEqual(getBookingCollectedAmount({
    estimatedAmount: 500,
    advanceAmount: 125,
    paymentStatus: 'paid',
    advancePaymentStatus: 'paid',
  }), { total: 500, advance: 125, final: 0, collected: 125 });
});

test('unpaid advance is not counted merely because a final payment flag is set', () => {
  assert.deepEqual(getBookingCollectedAmount({
    finalAmount: 300,
    advanceAmount: 100,
    walletPaidAmount: 0,
    onlinePaidAmount: 0,
    advancePaymentStatus: 'failed',
    paymentStatus: 'failed',
    finalPaymentStatus: 'paid',
  }), { total: 300, advance: 0, final: 200, collected: 200 });
});
