import { createSign } from 'node:crypto';

let cachedAccessToken = null;
let tokenExpiresAt = 0;
let initializationAttempted = false;
let serviceAccount = null;

function getServiceAccount() {
  if (serviceAccount) return serviceAccount;
  if (initializationAttempted) return null;
  initializationAttempted = true;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) {
    console.warn('[FCM] FIREBASE_SERVICE_ACCOUNT_JSON is not configured; push delivery is disabled.');
    return null;
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
      throw new Error('Service account JSON is missing required fields.');
    }
    serviceAccount = parsed;
    return serviceAccount;
  } catch (error) {
    console.error('[FCM] Service-account configuration is invalid:', String(error?.message || 'invalid JSON'));
    return null;
  }
}

function base64Url(value) {
  return Buffer.from(value).toString('base64url');
}

async function getGoogleAccessToken(account) {
  if (cachedAccessToken && Date.now() < tokenExpiresAt - 60_000) return cachedAccessToken;
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64Url(JSON.stringify({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = header + '.' + claims;
  const signer = createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const assertion = unsigned + '.' + signer.sign(account.private_key, 'base64url');
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) {
    throw new Error('Google OAuth token exchange failed (' + response.status + ').');
  }
  cachedAccessToken = payload.access_token;
  tokenExpiresAt = Date.now() + Number(payload.expires_in || 3600) * 1000;
  return cachedAccessToken;
}

export async function sendFirebasePush({ tokens, title, body, link, notificationId }) {
  const account = getServiceAccount();
  const validTokens = [...new Set((tokens || []).filter((token) => typeof token === 'string' && token.length >= 20 && token.length <= 4096))];
  if (!account || validTokens.length === 0) return { successCount: 0, failureCount: 0, skipped: true };

  const accessToken = await getGoogleAccessToken(account);
  const endpoint = 'https://fcm.googleapis.com/v1/projects/' + encodeURIComponent(account.project_id) + '/messages:send';
  const data = {
    title: String(title || 'ServDeal update').slice(0, 120),
    body: String(body || '').slice(0, 500),
    link: String(link || '').slice(0, 500),
    notificationId: String(notificationId || ''),
  };
  const outcomes = await Promise.all(validTokens.map(async (token) => {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { authorization: 'Bearer ' + accessToken, 'content-type': 'application/json' },
      body: JSON.stringify({ message: { token, data, android: { priority: 'HIGH' } } }),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return { success: true, invalid: false };
    const payload = await response.json().catch(() => ({}));
    const errorCode = payload?.error?.details?.find((item) => item['@type']?.includes('FcmError'))?.errorCode;
    return {
      success: false,
      invalid: errorCode === 'UNREGISTERED' || errorCode === 'INVALID_ARGUMENT',
    };
  }));
  return {
    successCount: outcomes.filter((item) => item.success).length,
    failureCount: outcomes.filter((item) => !item.success).length,
    invalidTokens: validTokens.filter((token, index) => outcomes[index].invalid),
  };
}
