import test from 'node:test';
import assert from 'node:assert/strict';
import { sendSmsOtp } from '../src/services/smsService.js';

test('MSG91 OTP request receives the booking-specific expiry in minutes', async () => {
  const originalEnv = {
    SMS_PROVIDER: process.env.SMS_PROVIDER,
    MSG91_AUTH_KEY: process.env.MSG91_AUTH_KEY,
    MSG91_OTP_TEMPLATE_ID: process.env.MSG91_OTP_TEMPLATE_ID,
  };
  const originalFetch = globalThis.fetch;
  let requestedUrl;

  process.env.SMS_PROVIDER = 'msg91';
  process.env.MSG91_AUTH_KEY = 'test-auth-key';
  process.env.MSG91_OTP_TEMPLATE_ID = 'test-template';

  globalThis.fetch = async (url) => {
    requestedUrl = new URL(url);
    return { ok: true, json: async () => ({ type: 'success', request_id: 'test-request' }) };
  };

  try {
    await sendSmsOtp('9876543210', '123456', 30);
    assert.equal(requestedUrl.searchParams.get('otp_expiry'), '30');
    assert.equal(requestedUrl.searchParams.get('otp'), '123456');
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
