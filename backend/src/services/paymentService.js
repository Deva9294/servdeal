import crypto from 'crypto';
import Stripe from 'stripe';
import Razorpay from 'razorpay';

let stripe;
let razorpay;

export const getStripe = () => {
  if (!stripe && process.env.STRIPE_SECRET_KEY) {
    stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  }
  return stripe;
};

export const isRazorpayConfigured = () =>
  Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

export const getRazorpay = () => {
  if (!razorpay && isRazorpayConfigured()) {
    razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
  }
  return razorpay;
};

const getPayuKey = () => process.env.PAYU_MERCHANT_KEY || process.env.PAYU_KEY;
const getPayuSalt = () => process.env.PAYU_MERCHANT_SALT || process.env.PAYU_SALT;

export const getPayuActionUrl = (baseUrl = process.env.PAYU_BASE_URL, environment = process.env.PAYU_ENV) => {
  const rawBaseUrl = String(baseUrl || '').trim();
  if (!rawBaseUrl) {
    return environment === 'production'
      ? 'https://secure.payu.in/_payment'
      : 'https://test.payu.in/_payment';
  }
  const withProtocol = /^https?:\/\//i.test(rawBaseUrl) ? rawBaseUrl : `https://${rawBaseUrl}`;
  const normalizedBaseUrl = withProtocol.replace(/\/+$/, '');
  return normalizedBaseUrl.endsWith('/_payment')
    ? normalizedBaseUrl
    : `${normalizedBaseUrl}/_payment`;
};

const PAYU_ACTION_URL = getPayuActionUrl();

export const isPayuConfigured = () => Boolean(getPayuKey() && getPayuSalt());

const buildPayuHash = ({
  key,
  txnid,
  amount,
  productinfo,
  firstname,
  email,
  udf1 = '',
  udf2 = '',
  udf3 = '',
  udf4 = '',
  udf5 = '',
  udf6 = '',
  udf7 = '',
  udf8 = '',
  udf9 = '',
  udf10 = '',
}) => {
  const salt = getPayuSalt();
  const values = [
    key,
    txnid,
    amount,
    productinfo,
    firstname,
    email,
    udf1,
    udf2,
    udf3,
    udf4,
    udf5,
    udf6,
    udf7,
    udf8,
    udf9,
    udf10,
    salt,
  ];
  return crypto.createHash('sha512').update(values.join('|')).digest('hex');
};

export const buildPayuCheckoutProStaticHashes = ({ email = '' }) => {
  if (!isPayuConfigured()) throw new Error('PayU is not configured');
  const key = getPayuKey();
  const salt = getPayuSalt();
  const vasString = `${key}|vas_for_mobile_sdk|default|${salt}`;
  const paymentDetailsString = `${key}|payment_related_details_for_mobile_sdk|${key}:${email}|${salt}`;
  return {
    vasForMobileSdkHash: crypto.createHash('sha512').update(vasString).digest('hex'),
    paymentRelatedDetailsHash: crypto.createHash('sha512').update(paymentDetailsString).digest('hex'),
  };
};

export const buildPayuPayload = ({
  amount,
  txnid,
  productinfo,
  firstname,
  email,
  phone,
  purpose,
  bookingId,
  paymentId,
}) => {
  if (!isPayuConfigured()) {
    throw new Error('PayU is not configured. Add PAYU_MERCHANT_KEY and PAYU_MERCHANT_SALT to the backend environment.');
  }

  const payload = {
    key: getPayuKey(),
    txnid,
    amount: Number(amount).toFixed(2),
    productinfo,
    firstname,
    email,
    phone,
    surl: `${process.env.SERVER_URL || process.env.CLIENT_URL || 'http://localhost:5000'}/api/v1/payments/payu/callback`,
    furl: `${process.env.SERVER_URL || process.env.CLIENT_URL || 'http://localhost:5000'}/api/v1/payments/payu/callback`,
    service_provider: 'payu_paisa',
    udf1: purpose || '',
    udf2: bookingId ? String(bookingId) : '',
    udf3: paymentId ? String(paymentId) : '',
    udf4: '',
    udf5: '',
    udf6: '',
    udf7: '',
    udf8: '',
    udf9: '',
    udf10: '',
  };

  return {
    ...payload,
    hash: buildPayuHash(payload),
    action: PAYU_ACTION_URL,
    ...buildPayuCheckoutProStaticHashes({ email }),
  };
};


// PayU CheckoutPro SDK dynamic hashes. The SDK supplies the unsigned hash string;
// the merchant salt is appended only on this server. Hosted-checkout hashes are
// deliberately not reused for the native SDK.
const CHECKOUT_PRO_HASH_NAMES = new Set([
  'payment',
  'vas_for_mobile_sdk',
  'payment_related_details_for_mobile_sdk',
  'getBinInfo',
  'get_eligible_payment',
  'get_eligible_payment_options',
  'validateVPA',
  'get_checkout_details',
  'checkBalanceApiHash',
]);

export const generatePayuCheckoutProHash = ({
  hashName,
  hashString,
  payment,
  expectedEmail,
  postSalt = '',
  hashType = 'V1',
}) => {
  const salt = getPayuSalt();
  const merchantKey = getPayuKey();
  if (!salt || !merchantKey) throw new Error('PayU is not configured');
  if (!payment || payment.gateway !== 'payu' || payment.status !== 'created') {
    throw new Error('A pending PayU payment is required');
  }
  if (!CHECKOUT_PRO_HASH_NAMES.has(String(hashName || ''))) {
    throw new Error('Unsupported PayU CheckoutPro hash name');
  }
  if (typeof hashString !== 'string' || hashString.length < 3 || hashString.length > 4096) {
    throw new Error('Invalid PayU CheckoutPro hash string');
  }
  if (typeof postSalt !== 'string' || postSalt.length > 512 || postSalt.length > 0) {
    throw new Error('PayU postSalt is not enabled for this merchant integration');
  }

  const fields = hashString.split('|');
  if (fields[0] !== merchantKey) {
    throw new Error('PayU merchant key does not match');
  }

  // The payment-initiation hash is transaction-bound: the SDK-provided
  // transaction ID and amount must match the authenticated server-side record.
  if (hashName === 'payment') {
    if (fields.length < 5
      || !/^[A-Za-z0-9]{1,25}$/.test(fields[1] || '')
      || fields[1] !== String(payment.gatewayOrderId)
      || Number(fields[2]).toFixed(2) !== Number(payment.amount).toFixed(2)
      || (expectedEmail && ![fields[4], fields[5]].some((candidate) => String(candidate || '').toLowerCase() === String(expectedEmail).toLowerCase()))) {
      throw new Error('PayU SDK payment hash does not match the pending payment');
    }
  }

  const signed = hashString + salt + postSalt;
  if (hashType === 'V2') {
    return crypto.createHmac('sha256', salt).update(hashString).digest('hex');
  }
  if (hashType !== 'V1') throw new Error('Unsupported PayU CheckoutPro hash version');
  return crypto.createHash('sha512').update(signed).digest('hex');
};

export const verifyPayuResponseHash = (data) => {
  const salt = getPayuSalt();
  if (!salt) return false;

  const {
    status = '',
    firstname = '',
    email = '',
    productinfo = '',
    amount = '',
    txnid = '',
    key = '',
    hash = '',
    udf1 = '',
    udf2 = '',
    udf3 = '',
    udf4 = '',
    udf5 = '',
    udf6 = '',
    udf7 = '',
    udf8 = '',
    udf9 = '',
    udf10 = '',
  } = data;

  const values = [
    salt,
    status,
    udf10,
    udf9,
    udf8,
    udf7,
    udf6,
    udf5,
    udf4,
    udf3,
    udf2,
    udf1,
    email,
    firstname,
    productinfo,
    amount,
    txnid,
    key,
  ];

  const expected = crypto.createHash('sha512').update(values.join('|')).digest('hex');
  const supplied = String(hash || '').toLowerCase();
  if (!/^[a-f0-9]{128}$/.test(supplied)) return false;
  const expectedBuffer = Buffer.from(expected, 'hex');
  const suppliedBuffer = Buffer.from(supplied, 'hex');
  return suppliedBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(expectedBuffer, suppliedBuffer);
};

export const buildPayuVerifyPaymentHash = (txnid) => {
  const key = getPayuKey();
  const salt = getPayuSalt();
  if (!key || !salt) throw new Error('PayU is not configured');
  if (typeof txnid !== 'string' || !/^[A-Za-z0-9]{1,25}$/.test(txnid)) {
    throw new Error('Invalid PayU transaction reference');
  }
  return crypto.createHash('sha512')
    .update(`${key}|verify_payment|${txnid}|${salt}`)
    .digest('hex');
};

export const verifyPayuTransaction = async (txnid) => {
  const key = getPayuKey();
  if (!key || !getPayuSalt()) throw new Error('PayU is not configured');
  const hash = buildPayuVerifyPaymentHash(txnid);

  const isProduction = process.env.PAYU_ENV === 'production' ||
    (process.env.PAYU_ENV !== 'test' && !getPayuActionUrl().includes('test.payu.in'));
  const endpoint = isProduction
    ? 'https://info.payu.in/merchant/postservice.php?form=2'
    : 'https://test.payu.in/merchant/postservice.php?form=2';
  const body = new URLSearchParams({ key, command: 'verify_payment', var1: txnid, hash });
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`PayU verification service returned HTTP ${response.status}`);
  const result = await response.json();
  const details = result?.transaction_details?.[txnid];
  if (Number(result?.status) !== 1 || !details || details.status === 'Not Found') {
    return { found: false, message: String(result?.msg || 'PayU has not found this transaction yet.') };
  }
  if (String(details.txnid || '') !== txnid || (details.key && String(details.key) !== key)) {
    throw new Error('PayU verification response does not match the merchant transaction');
  }
  return { found: true, details };
};

export const createRazorpayOrder = async ({ amount, receipt }) => {
  const rzp = getRazorpay();
  if (!rzp) throw new Error('Razorpay is not configured');
  const order = await rzp.orders.create({
    amount: Math.round(amount * 100),
    currency: 'INR',
    receipt,
  });
  return order;
};

export const verifyRazorpaySignature = ({
  orderId,
  paymentId,
  signature,
}) => {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) return false;
  const body = `${orderId}|${paymentId}`;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(body)
    .digest('hex');
  return expected === signature;
};

export const calculateCommission = (amount) => {
  const rate = Number(process.env.PLATFORM_COMMISSION || 15) / 100;
  const commission = Math.round(amount * rate);
  return { commission, providerEarning: amount - commission };
};
