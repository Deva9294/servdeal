import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateProviderSettlement } from '../src/services/providerSettlementService.js';

const base = {
  status: 'completed',
  otpVerifiedComplete: true,
  finalAmount: 299,
  advanceAmount: 200,
  walletPaidAmount: 100,
  onlinePaidAmount: 100,
  advancePaymentStatus: 'paid',
  finalPaymentStatus: 'paid',
  refundedAmount: 0,
  refundReservedAmount: 0,
};

test('settlement waits for verified completion and full collection', () => {
  assert.equal(calculateProviderSettlement({ ...base, otpVerifiedComplete: false }, { platformFee: 0 }).eligible, false);
  assert.equal(calculateProviderSettlement({ ...base, finalPaymentStatus: 'pending' }, { platformFee: 0 }).reason, 'customer_balance_not_fully_collected');
});

test('settlement calculates net payable after refunds and approved fee', () => {
  const result = calculateProviderSettlement({ ...base, refundedAmount: 20 }, { platformFee: 15 });
  assert.equal(result.eligible, true);
  assert.equal(result.grossCollected, 299);
  assert.equal(result.providerPayable, 264);
});

test('settlement is held while a refund is reserved', () => {
  assert.equal(calculateProviderSettlement({ ...base, refundReservedAmount: 10 }, { platformFee: 0 }).reason, 'refund_pending');
});

test('settlement requires an explicit platform fee policy', () => {
  assert.throws(() => calculateProviderSettlement(base), /approved platform fee/);
});

test('settlement rejects a fee greater than net collected funds', () => {
  assert.throws(() => calculateProviderSettlement({ ...base, refundedAmount: 290 }, { platformFee: 20 }), /cannot exceed/);
});
