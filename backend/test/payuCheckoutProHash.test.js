import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { generatePayuCheckoutProHash } from '../src/services/paymentService.js';

const previousKey = process.env.PAYU_MERCHANT_KEY;
const previousSalt = process.env.PAYU_MERCHANT_SALT;
process.env.PAYU_MERCHANT_KEY = 'merchant-test-key';
process.env.PAYU_MERCHANT_SALT = 'merchant-test-salt';

const payment = {
  gateway: 'payu',
  status: 'created',
  gatewayOrderId: 'SD-ORDER-123',
  amount: 299.00,
};

test('CheckoutPro payment hash is generated server-side and bound to stored order and amount', () => {
  const input = 'merchant-test-key|SD-ORDER-123|299.00|ServDeal booking|customer@example.com|||||';
  const actual = generatePayuCheckoutProHash({ hashName: 'payment', hashString: input, payment, expectedEmail: 'customer@example.com' });
  const expected = crypto.createHash('sha512').update(input + 'merchant-test-salt').digest('hex');
  assert.equal(actual, expected);
});

test('CheckoutPro payment hash rejects a different transaction ID', () => {
  const input = 'merchant-test-key|OTHER-ORDER|299.00|ServDeal booking|customer@example.com|||||';
  assert.throws(() => generatePayuCheckoutProHash({ hashName: 'payment', hashString: input, payment }), /does not match/);
});

test('CheckoutPro payment hash rejects a different amount', () => {
  const input = 'merchant-test-key|SD-ORDER-123|1.00|ServDeal booking|customer@example.com|||||';
  assert.throws(() => generatePayuCheckoutProHash({ hashName: 'payment', hashString: input, payment }), /does not match/);
});

test('CheckoutPro rejects unknown hash names and mismatched merchant key', () => {
  assert.throws(() => generatePayuCheckoutProHash({ hashName: 'arbitraryHash', hashString: 'merchant-test-key|x', payment }), /Unsupported/);
  assert.throws(() => generatePayuCheckoutProHash({ hashName: 'getBinInfo', hashString: 'wrong-key|command|value', payment }), /merchant key/);
});


test('CheckoutPro payment hash rejects a different customer email', () => {
  const input = 'merchant-test-key|SD-ORDER-123|299.00|ServDeal booking|attacker@example.com|||||';
  assert.throws(() => generatePayuCheckoutProHash({ hashName: 'payment', hashString: input, payment, expectedEmail: 'customer@example.com' }), /does not match/);
});

test('CheckoutPro does not accept client-selected postSalt for disabled split settlements', () => {
  assert.throws(() => generatePayuCheckoutProHash({
    hashName: 'getBinInfo',
    hashString: 'merchant-test-key|command|value',
    payment,
    postSalt: 'attacker-controlled',
  }), /postSalt is not enabled/);
});

test('CheckoutPro rejects paid payments and unsupported hash versions', () => {
  assert.throws(() => generatePayuCheckoutProHash({ hashName: 'getBinInfo', hashString: 'merchant-test-key|command|value', payment: { ...payment, status: 'paid' } }), /pending PayU payment/);
  assert.throws(() => generatePayuCheckoutProHash({ hashName: 'getBinInfo', hashString: 'merchant-test-key|command|value', payment, hashType: 'V3' }), /hash version/);
});

test('CheckoutPro V2 uses HMAC-SHA256 with the merchant salt as key', () => {
  const input = 'merchant-test-key|SD-ORDER-123|299.00|ServDeal booking|customer@example.com';
  const actual = generatePayuCheckoutProHash({ hashName: 'payment', hashString: input, payment, hashType: 'V2' });
  const expected = crypto.createHmac('sha256', 'merchant-test-salt').update(input).digest('hex');
  assert.equal(actual, expected);
});

test('CheckoutPro helper refuses missing merchant credentials', () => {
  delete process.env.PAYU_MERCHANT_SALT;
  assert.throws(() => generatePayuCheckoutProHash({ hashName: 'getBinInfo', hashString: 'merchant-test-key|command|value', payment }), /not configured/);
  process.env.PAYU_MERCHANT_SALT = 'merchant-test-salt';
});

test.after(() => {
  if (previousKey === undefined) delete process.env.PAYU_MERCHANT_KEY;
  else process.env.PAYU_MERCHANT_KEY = previousKey;
  if (previousSalt === undefined) delete process.env.PAYU_MERCHANT_SALT;
  else process.env.PAYU_MERCHANT_SALT = previousSalt;
});
