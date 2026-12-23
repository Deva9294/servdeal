import test from 'node:test';
import assert from 'node:assert/strict';
import PaymentLog from '../src/models/PaymentLog.js';

test('PayU callback processor labels pass PaymentLog validation', () => {
  for (const processedBy of [
    'payu_verify',
    'payu_callback',
    'payu_callback_retry',
    'payu_callback_race',
  ]) {
    const log = new PaymentLog({
      user: '507f1f77bcf86cd799439011',
      gateway: 'payu',
      amount: 500,
      status: 'paid',
      processedBy,
    });
    assert.equal(log.validateSync(), undefined, `unexpected validation error for ${processedBy}`);
  }
});
