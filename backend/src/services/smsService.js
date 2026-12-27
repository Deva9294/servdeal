import { normalizeIndianPhone, toE164Indian } from '../utils/phone.js';

const BRAND = 'ServDeal';

/**
 * SMS providers: console (dev) | twilio | msg91
 * Set SMS_PROVIDER in .env
 */
export async function sendSmsOtp(phone, otp, expiryMinutes = Number(process.env.OTP_EXPIRE_MINUTES || 10)) {
  const normalized = normalizeIndianPhone(phone);
  if (!normalized) {
    throw new Error('Invalid Indian mobile number. Use 10 digits starting with 6-9.');
  }

  const requestedExpiry = Number(expiryMinutes);
  const validExpiryMinutes = Number.isFinite(requestedExpiry) && requestedExpiry > 0
    ? Math.max(1, Math.floor(requestedExpiry))
    : 10;
  const provider = (process.env.SMS_PROVIDER || 'auto').toLowerCase();
  const message = `Your ${BRAND} OTP is ${otp}. Valid for ${validExpiryMinutes} minutes. Do not share with anyone.`;

  if (provider === 'console') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Console SMS delivery is disabled in production. Configure Twilio or MSG91.');
    }
    if (process.env.NODE_ENV === 'test') return { success: true, provider: 'test-console' };
    console.log(`[SMS:console] To +91${normalized}: ${message}`);
    return { success: true, provider: 'console' };
  }

  if (provider === 'twilio' || (provider === 'auto' && process.env.TWILIO_ACCOUNT_SID)) {
    return sendViaTwilio(normalized, message);
  }

  if (provider === 'msg91' || (provider === 'auto' && process.env.MSG91_AUTH_KEY)) {
    return sendViaMsg91(normalized, otp, message, validExpiryMinutes);
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('No production SMS provider is configured. Set SMS_PROVIDER to twilio or msg91.');
  }
  if (process.env.NODE_ENV === 'test') return { success: true, provider: 'test-console' };
  console.log(`[SMS:dev-console] To +91${normalized}: ${message}`);
  return { success: true, provider: 'dev-console' };
}

async function sendViaTwilio(phone10, body) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_PHONE;
  if (!sid || !token || !from) {
    throw new Error('Twilio not configured. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE');
  }

  const auth = Buffer.from(`${sid}:${token}`).toString('base64');
  const params = new URLSearchParams({
    To: toE164Indian(phone10),
    From: from.startsWith('+') ? from : `+${from}`,
    Body: body,
  });

  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Twilio SMS failed: ${err}`);
  }
  return { success: true, provider: 'twilio' };
}

async function sendViaMsg91(phone10, otp, message, expiryMinutes) {
  const authKey = process.env.MSG91_AUTH_KEY;
  const templateId = process.env.MSG91_OTP_TEMPLATE_ID;
  const sender = process.env.MSG91_SENDER_ID || 'SRVDEA';

  if (!authKey) {
    throw new Error('MSG91 not configured. Set MSG91_AUTH_KEY');
  }

  // MSG91 OTP API (recommended when template is approved)
  if (templateId) {
    const url = new URL('https://control.msg91.com/api/v5/otp');
    url.searchParams.set('otp', otp);
    url.searchParams.set('otp_expiry', String(expiryMinutes));
    url.searchParams.set('mobile', `91${phone10}`);
    url.searchParams.set('authkey', authKey);
    url.searchParams.set('template_id', templateId);

    const res = await fetch(url.toString(), {
      method: 'POST',
      signal: AbortSignal.timeout(12000),
    });
    const data = await res.json().catch(() => ({}));
    // MSG91 may return HTTP 200 for an application-level error. Treat only
    // an explicit provider success as accepted; never tell the app OTP was sent otherwise.
    const providerType = String(data.type || '').toLowerCase();
    if (!res.ok || providerType !== 'success') {
      const reason = typeof data.message === 'string' ? data.message : 'Provider did not confirm the OTP request.';
      throw new Error(`MSG91 OTP send failed: ${reason}`);
    }
    return { success: true, provider: 'msg91-otp' };
  }

  // Generic transactional SMS
  const res = await fetch('https://control.msg91.com/api/v5/flow/', {
    method: 'POST',
    headers: {
      authkey: authKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      template_id: process.env.MSG91_FLOW_TEMPLATE_ID,
      short_url: '0',
      recipients: [
        {
          mobiles: `91${phone10}`,
          var1: otp,
          message,
        },
      ],
    }),
  });

  if (!res.ok) {
    const legacy = await fetch(
      `https://api.msg91.com/api/sendhttp.php?authkey=${authKey}&mobiles=91${phone10}&message=${encodeURIComponent(message)}&sender=${sender}&route=4&country=91`
    );
    if (!legacy.ok) throw new Error('MSG91 SMS send failed');
    return { success: true, provider: 'msg91-http' };
  }

  return { success: true, provider: 'msg91-flow' };
}


/**
 * Send a transactional notification (not an OTP).
 * MSG91 requires an approved Flow template with var1=title and var2=body.
 */
export async function sendSmsNotification(phone, title, body) {
  const normalized = normalizeIndianPhone(phone);
  if (!normalized) throw new Error('Invalid Indian mobile number for notification.');

  const provider = (process.env.SMS_PROVIDER || 'auto').toLowerCase();
  const message = `${String(title || 'ServDeal notification').slice(0, 80)}: ${String(body || '').slice(0, 300)}`;

  if (provider === 'console') {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Console SMS delivery is disabled in production.');
    }
    console.log('[SMS notification:console] Notification queued.');
    return { success: true, provider: 'console' };
  }

  if (provider === 'twilio' || (provider === 'auto' && process.env.TWILIO_ACCOUNT_SID)) {
    return sendViaTwilio(normalized, message);
  }

  if (provider === 'msg91' || (provider === 'auto' && process.env.MSG91_AUTH_KEY)) {
    const authKey = process.env.MSG91_AUTH_KEY;
    const templateId = process.env.MSG91_FLOW_TEMPLATE_ID;
    if (!authKey || !templateId) {
      throw new Error('MSG91 transactional SMS requires MSG91_AUTH_KEY and an approved MSG91_FLOW_TEMPLATE_ID.');
    }
    const response = await fetch('https://control.msg91.com/api/v5/flow/', {
      method: 'POST',
      headers: { authkey: authKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        template_id: templateId,
        short_url: '0',
        recipients: [{ mobiles: `91${normalized}`, var1: String(title || 'ServDeal'), var2: String(body || '') }],
      }),
      signal: AbortSignal.timeout(12000),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.type === 'error') {
      throw new Error('MSG91 transactional SMS delivery failed.');
    }
    return { success: true, provider: 'msg91-flow' };
  }

  throw new Error('No production SMS provider configured. Set SMS_PROVIDER to twilio or msg91 and add its credentials.');
}
