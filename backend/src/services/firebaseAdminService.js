import admin from 'firebase-admin';

let firebaseApp = null;
let initializationAttempted = false;

function getFirebaseApp() {
  if (firebaseApp) return firebaseApp;
  if (initializationAttempted) return null;
  initializationAttempted = true;

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) {
    console.warn('[FCM] FIREBASE_SERVICE_ACCOUNT_JSON is not configured; push delivery is disabled.');
    return null;
  }

  try {
    const serviceAccount = JSON.parse(raw);
    if (!serviceAccount.project_id || !serviceAccount.client_email || !serviceAccount.private_key) {
      throw new Error('Service account JSON is missing required fields.');
    }
    firebaseApp = admin.apps.length
      ? admin.app()
      : admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
    return firebaseApp;
  } catch (error) {
    console.error('[FCM] Firebase Admin initialization failed:', String(error?.message || 'invalid configuration'));
    return null;
  }
}

export async function sendFirebasePush({ tokens, title, body, link, notificationId }) {
  const app = getFirebaseApp();
  const validTokens = [...new Set((tokens || []).filter((token) => typeof token === 'string' && token.length >= 20 && token.length <= 4096))];
  if (!app || validTokens.length === 0) return { successCount: 0, failureCount: 0, skipped: true };

  const result = await app.messaging().sendEachForMulticast({
    tokens: validTokens,
    data: {
      title: String(title || 'ServDeal update').slice(0, 120),
      body: String(body || '').slice(0, 500),
      link: String(link || '').slice(0, 500),
      notificationId: String(notificationId || ''),
    },
    android: { priority: 'high' },
  });

  const invalidTokens = [];
  result.responses.forEach((response, index) => {
    const code = response.error?.code;
    if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token') {
      invalidTokens.push(validTokens[index]);
    }
  });
  return { successCount: result.successCount, failureCount: result.failureCount, invalidTokens };
}
