import test from 'node:test';
import assert from 'node:assert/strict';
import { getPayuActionUrl } from '../src/services/paymentService.js';

test('PayU host without a scheme is normalized to HTTPS', () => {
  assert.equal(getPayuActionUrl('test.payu.in'), 'https://test.payu.in/_payment');
});

test('PayU base URL with a trailing slash is normalized', () => {
  assert.equal(getPayuActionUrl('https://test.payu.in/'), 'https://test.payu.in/_payment');
});

test('PayU payment endpoint is not appended twice', () => {
  assert.equal(getPayuActionUrl('https://test.payu.in/_payment/'), 'https://test.payu.in/_payment');
});

test('PayU environment fallback selects the correct host', () => {
  assert.equal(getPayuActionUrl('', 'production'), 'https://secure.payu.in/_payment');
  assert.equal(getPayuActionUrl('', 'test'), 'https://test.payu.in/_payment');
});
