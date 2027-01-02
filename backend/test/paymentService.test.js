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

import { getPayuVerifyPaymentUrl, isPayuSandbox } from '../src/services/paymentService.js';

test('PayU verification defaults to sandbox when checkout environment is unset', () => {
  assert.equal(isPayuSandbox('', ''), true);
  assert.equal(getPayuVerifyPaymentUrl('', ''), 'https://test.payu.in/merchant/postservice.php?form=2');
});

test('PayU verification follows explicit sandbox and production settings', () => {
  assert.equal(getPayuVerifyPaymentUrl('sandbox', ''), 'https://test.payu.in/merchant/postservice.php?form=2');
  assert.equal(getPayuVerifyPaymentUrl('production', ''), 'https://info.payu.in/merchant/postservice.php?form=2');
});

test('PayU verification infers the environment from configured checkout host', () => {
  assert.equal(getPayuVerifyPaymentUrl('', 'https://test.payu.in'), 'https://test.payu.in/merchant/postservice.php?form=2');
  assert.equal(getPayuVerifyPaymentUrl('', 'https://secure.payu.in'), 'https://info.payu.in/merchant/postservice.php?form=2');
});
