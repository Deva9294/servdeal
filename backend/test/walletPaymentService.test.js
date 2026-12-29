import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateWalletPaymentSplit,
  getActualBookingAdvanceCollected,
  getBookingWalletDebitTransactionId,
  isSameWalletDebitAmount,
} from '../src/services/walletPaymentService.js';

test('wallet is applied first and only the remaining amount goes to PayU', () => {
  assert.deepEqual(calculateWalletPaymentSplit(299, 200), {
    walletPaidAmount: 200,
    onlinePaidAmount: 99,
  });
});

test('wallet covers the full advance without an online balance', () => {
  assert.deepEqual(calculateWalletPaymentSplit(299, 500), {
    walletPaidAmount: 299,
    onlinePaidAmount: 0,
  });
});

test('empty wallet sends the full advance online', () => {
  assert.deepEqual(calculateWalletPaymentSplit(299, 0), {
    walletPaidAmount: 0,
    onlinePaidAmount: 299,
  });
});

test('currency split is rounded to paise and negative balances are ignored', () => {
  assert.deepEqual(calculateWalletPaymentSplit(100.105, -20), {
    walletPaidAmount: 0,
    onlinePaidAmount: 100.11,
  });
  assert.deepEqual(calculateWalletPaymentSplit(100.10, 30.105), {
    walletPaidAmount: 30.11,
    onlinePaidAmount: 69.99,
  });
});

test('actual advance collection never exceeds the booking total', () => {
  assert.equal(getActualBookingAdvanceCollected({
    finalAmount: 250,
    walletPaidAmount: 100,
    onlinePaidAmount: 200,
  }), 250);
});

test('legacy paid booking falls back to its recorded advance', () => {
  assert.equal(getActualBookingAdvanceCollected({
    estimatedAmount: 500,
    advanceAmount: 125,
    advancePaymentStatus: 'paid',
  }), 125);
});

test('wallet debit transaction identity is stable per booking', () => {
  assert.equal(
    getBookingWalletDebitTransactionId('booking-123'),
    'BOOKING-WALLET-DEBIT-booking-123',
  );
  assert.throws(() => getBookingWalletDebitTransactionId(''));
});

test('wallet debit duplicate check compares paise, not floating point representation', () => {
  assert.equal(isSameWalletDebitAmount(99.1, 99.10), true);
  assert.equal(isSameWalletDebitAmount(99.10, 99.11), false);
});
