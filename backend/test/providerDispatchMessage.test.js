import test from 'node:test';
import assert from 'node:assert/strict';
import { getProviderDispatchCustomerNotification } from '../src/services/providerDispatchMessage.js';

test('customer notification confirms provider request only after dispatch succeeds', () => {
  const booking = { category: 'Plumbing', bookingId: 'SD-1001' };
  const dispatched = getProviderDispatchCustomerNotification(booking, true);
  assert.equal(dispatched.title, 'Service Booked Successfully');
  assert.match(dispatched.message, /Provider request has been sent/);

  const pending = getProviderDispatchCustomerNotification(booking, false);
  assert.equal(pending.title, 'Payment Confirmed - Provider Assignment Pending');
  assert.doesNotMatch(pending.message, /Provider request has been sent/);
  assert.match(pending.message, /finalizing the provider request/);
});
