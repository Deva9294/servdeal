import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateProviderSettlement, SETTLEMENT_POLICY } from '../src/services/providerSettlementService.js';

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

test('default policy is 2% commission and 18% GST on commission', () => {
  assert.deepEqual(SETTLEMENT_POLICY, { commissionRate: 0.02, gstRateOnCommission: 0.18 });
});

test('settlement waits for verified completion and full collection', () => {
  assert.equal(calculateProviderSettlement({ ...base, otpVerifiedComplete: false }).eligible, false);
  assert.equal(calculateProviderSettlement({ ...base, finalPaymentStatus: 'pending' }).reason, 'customer_balance_not_fully_collected');
});

test('₹299 settlement calculates ₹5.98 commission, ₹1.08 GST and ₹291.94 provider payable', () => {
  const result = calculateProviderSettlement(base);
  assert.equal(result.eligible, true);
  assert.equal(result.grossCollected, 299);
  assert.equal(result.platformCommission, 5.98);
  assert.equal(result.gstOnCommission, 1.08);
  assert.equal(result.totalPlatformDeduction, 7.06);
  assert.equal(result.providerPayable, 291.94);
});

test('refund reduces net collected base before commission and GST', () => {
  const result = calculateProviderSettlement({ ...base, refundedAmount: 20 });
  assert.equal(result.netCollected, 279);
  assert.equal(result.platformCommission, 5.58);
  assert.equal(result.gstOnCommission, 1);
  assert.equal(result.providerPayable, 272.42);
});

test('actual collected advance is not counted again as final payment', () => {
  const fullyAdvanced = { ...base, advanceAmount: 0, walletPaidAmount: 299, onlinePaidAmount: 0 };
  const result = calculateProviderSettlement(fullyAdvanced);
  assert.equal(result.eligible, true);
  assert.equal(result.grossCollected, 299);
  assert.equal(result.providerPayable, 291.94);
});

test('legacy paid advance flag is accepted when split collection fields are absent', () => {
  const legacy = { ...base, walletPaidAmount: 0, onlinePaidAmount: 0, advancePaymentStatus: 'paid' };
  const result = calculateProviderSettlement(legacy);
  assert.equal(result.eligible, true);
  assert.equal(result.grossCollected, 299);
  assert.equal(result.providerPayable, 291.94);
});

test('settlement is held while a refund is reserved', () => {
  assert.equal(calculateProviderSettlement({ ...base, refundReservedAmount: 10 }).reason, 'refund_pending');
});

test('invalid commission/GST rates are rejected', () => {
  assert.throws(() => calculateProviderSettlement(base, { commissionRate: 2, gstRateOnCommission: 0.18 }), /Invalid settlement/);
});
