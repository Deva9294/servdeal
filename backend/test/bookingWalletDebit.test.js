import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateWalletPaymentSplit,
  getBookingWalletDebitTransactionId,
  isSameWalletDebitAmount,
} from '../src/services/walletPaymentService.js';

test('booking wallet debit receives a deterministic ledger transaction ID', () => {
  const id = '507f1f77bcf86cd799439011';
  assert.equal(
    getBookingWalletDebitTransactionId(id),
    'BOOKING-WALLET-DEBIT-507f1f77bcf86cd799439011'
  );
  assert.equal(getBookingWalletDebitTransactionId(id), getBookingWalletDebitTransactionId(id));
});

test('booking wallet debit idempotency rejects a different amount', () => {
  assert.equal(isSameWalletDebitAmount(125, 125), true);
  assert.equal(isSameWalletDebitAmount(125, 125.004), true);
  assert.equal(isSameWalletDebitAmount(125, 125.01), false);
  assert.equal(isSameWalletDebitAmount(Number.NaN, 125), false);
});

test('wallet debit retry does not alter the original split', () => {
  assert.deepEqual(calculateWalletPaymentSplit(299, 200), {
    walletPaidAmount: 200,
    onlinePaidAmount: 99,
  });
  assert.deepEqual(calculateWalletPaymentSplit(299, 400), {
    walletPaidAmount: 299,
    onlinePaidAmount: 0,
  });
});

test('booking wallet debit requires a valid booking identifier', () => {
  assert.throws(() => getBookingWalletDebitTransactionId(''));
  assert.throws(() => getBookingWalletDebitTransactionId('x'.repeat(129)));
});
