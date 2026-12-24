import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateProviderNetEarning, getBookingCollectedAmount } from '../src/services/providerEarningsService.js';

test('₹1000 earning deducts 2% commission and 18% GST on commission', () => {
  assert.deepEqual(calculateProviderNetEarning(1000), {
    grossCollected: 1000, refundedAmount: 0, netCollected: 1000,
    commissionRate: 0.02, platformCommission: 20,
    gstRateOnCommission: 0.18, gstOnCommission: 3.6,
    totalPlatformDeduction: 23.6, providerPayable: 976.4,
  });
});

test('refund is deducted before commission and GST are calculated', () => {
  const result = calculateProviderNetEarning(1000, 100);
  assert.equal(result.netCollected, 900);
  assert.equal(result.platformCommission, 18);
  assert.equal(result.gstOnCommission, 3.24);
  assert.equal(result.providerPayable, 878.76);
});

test('rejects invalid refund or commission inputs', () => {
  assert.throws(() => calculateProviderNetEarning(100, 101), /Invalid provider earning/);
  assert.throws(() => calculateProviderNetEarning(100, 0, 1.1, 0.18), /Invalid provider earning/);
});

test('final balance does not falsely include an uncollected advance', () => {
  const booking = {
    estimatedAmount: 1000, advanceAmount: 200, walletPaidAmount: 0, onlinePaidAmount: 0,
    advancePaymentStatus: 'pending', finalPaymentStatus: 'paid',
  };
  assert.deepEqual(getBookingCollectedAmount(booking), { total: 1000, advance: 0, final: 800, collected: 800 });
});

test('full payment requires confirmed advance and final balance flags', () => {
  const booking = {
    estimatedAmount: 1000, advanceAmount: 200, walletPaidAmount: 100, onlinePaidAmount: 100,
    advancePaymentStatus: 'paid', finalPaymentStatus: 'pending',
  };
  assert.deepEqual(getBookingCollectedAmount(booking), { total: 1000, advance: 200, final: 0, collected: 200 });
  assert.deepEqual(getBookingCollectedAmount({ ...booking, finalPaymentStatus: 'paid' }), {
    total: 1000, advance: 200, final: 800, collected: 1000,
  });
});
