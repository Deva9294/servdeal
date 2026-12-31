import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateWalletPaymentSplit, getActualBookingAdvanceCollected } from '../src/services/walletPaymentService.js';

test('wallet is applied first and PayU collects only the remaining advance', () => {
  assert.deepEqual(calculateWalletPaymentSplit(299, 200), {
    walletPaidAmount: 200,
    onlinePaidAmount: 99,
  });
});

test('wallet fully covers the advance without an online balance', () => {
  assert.deepEqual(calculateWalletPaymentSplit(299, 500), {
    walletPaidAmount: 299,
    onlinePaidAmount: 0,
  });
});

test('zero wallet balance leaves the full advance for online payment', () => {
  assert.deepEqual(calculateWalletPaymentSplit(299, 0), {
    walletPaidAmount: 0,
    onlinePaidAmount: 299,
  });
});

test('split amounts are rounded to paise and negative wallet values are ignored', () => {
  assert.deepEqual(calculateWalletPaymentSplit(299.99, 200.555), {
    walletPaidAmount: 200.56,
    onlinePaidAmount: 99.43,
  });
  assert.deepEqual(calculateWalletPaymentSplit(299, -50), {
    walletPaidAmount: 0,
    onlinePaidAmount: 299,
  });
});


test('actual advance collection is used when wallet fully covered a legacy zero-advanceAmount booking', () => {
  assert.equal(getActualBookingAdvanceCollected({
    finalAmount: 299, advanceAmount: 0, walletPaidAmount: 299, onlinePaidAmount: 0,
    advancePaymentStatus: 'paid',
  }), 299);
});

test('pending PayU amount is not treated as collected while wallet debit is counted', () => {
  assert.equal(getActualBookingAdvanceCollected({
    finalAmount: 499, advanceAmount: 299, walletPaidAmount: 200, onlinePaidAmount: 99,
    advancePaymentStatus: 'pending', paymentStatus: 'pending',
  }), 200);
});

test('actual advance collection combines wallet and PayU split, not final balance', () => {
  assert.equal(getActualBookingAdvanceCollected({
    finalAmount: 499, advanceAmount: 299, walletPaidAmount: 200, onlinePaidAmount: 99,
    advancePaymentStatus: 'paid', finalPaymentStatus: 'pending',
  }), 299);
});

test('legacy advance is used only when payment status confirms collection', () => {
  assert.equal(getActualBookingAdvanceCollected({
    finalAmount: 299, advanceAmount: 200, walletPaidAmount: 0, onlinePaidAmount: 0,
    advancePaymentStatus: 'paid',
  }), 200);
  assert.equal(getActualBookingAdvanceCollected({
    finalAmount: 299, advanceAmount: 200, walletPaidAmount: 0, onlinePaidAmount: 0,
    advancePaymentStatus: 'pending',
  }), 0);
});

test('actual advance collection is capped at the booking total', () => {
  assert.equal(getActualBookingAdvanceCollected({
    finalAmount: 299, advanceAmount: 350, walletPaidAmount: 350, onlinePaidAmount: 0,
    advancePaymentStatus: 'paid',
  }), 299);
});
