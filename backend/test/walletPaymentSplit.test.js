import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateWalletPaymentSplit } from '../src/services/walletPaymentService.js';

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
