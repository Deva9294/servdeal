import test from 'node:test';
import assert from 'node:assert/strict';
import { getProviderDispatchCustomerMessage } from '../src/services/providerDispatchMessage.js';

test('customer message confirms provider request only after dispatch succeeds', () => {
  const booking = { category: 'Plumbing', bookingId: 'SD-1001' };
  assert.match(getProviderDispatchCustomerMessage(booking, true), /Provider request has been sent/);
  assert.doesNotMatch(getProviderDispatchCustomerMessage(booking, false), /Provider request has been sent/);
  assert.match(getProviderDispatchCustomerMessage(booking, false), /finalizing the provider request/);
});
