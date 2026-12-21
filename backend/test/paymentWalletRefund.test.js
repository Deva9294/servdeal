import test from 'node:test';
import assert from 'node:assert/strict';
import PaymentLog from '../src/models/PaymentLog.js';
import Booking from '../src/models/Booking.js';

test('PayU wallet callback processor labels pass PaymentLog validation', async () => {
  for (const processedBy of ['payu_verify', 'payu_callback', 'payu_callback_retry', 'payu_callback_race']) {
    const log = new PaymentLog({
      user: '507f1f77bcf86cd799439011',
      gateway: 'payu',
      amount: 500,
      status: 'paid',
      processedBy,
    });
    const error = log.validateSync();
    assert.equal(error, undefined, `unexpected validation error for ${processedBy}`);
  }
});

test('booking payment states accept a completed wallet refund', () => {
  const booking = new Booking({
    customer: '507f1f77bcf86cd799439011',
    service: '507f1f77bcf86cd799439012',
    category: 'Test service',
    scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
    paymentStatus: 'refunded',
    advancePaymentStatus: 'refunded',
    finalPaymentStatus: 'refunded',
  });
  const error = booking.validateSync();
  assert.equal(error, undefined);
});
