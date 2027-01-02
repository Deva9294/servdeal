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


/** Keep server-to-server verification on the same PayU environment as checkout. */
export const isPayuSandbox = (environment = process.env.PAYU_ENV, baseUrl = process.env.PAYU_BASE_URL) => {
  const env = String(environment || '').trim().toLowerCase();
  if (['production', 'prod', 'live'].includes(env)) return false;
  if (['sandbox', 'test', 'testing'].includes(env)) return true;
  const base = String(baseUrl || '').trim().toLowerCase();
  if (base.includes('test.payu.in')) return true;
  if (base.includes('secure.payu.in') || base.includes('info.payu.in')) return false;
  // Checkout defaults to PayU test.payu.in when no environment is specified.
  return true;
};

export const getPayuVerifyPaymentUrl = (environment = process.env.PAYU_ENV, baseUrl = process.env.PAYU_BASE_URL) => (
  isPayuSandbox(environment, baseUrl)
    ? 'https://test.payu.in/merchant/postservice.php?form=2'
    : 'https://info.payu.in/merchant/postservice.php?form=2'
);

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
  clientIp,
  deviceInfo,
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
    // PayU UPI Intent: lets supported Android browsers open the installed UPI app.
    pg: 'UPI',
    bankcode: 'INTENT',
    txn_s2s_flow: '4',
    s2s_client_ip: String(clientIp || '127.0.0.1').replace(/^::ffff:/, ''),
    s2s_device_info: String(deviceInfo || 'Mozilla/5.0'),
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
  };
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

  const additionalCharges = data.additionalCharges ?? data.additional_charges;
  const splitInfo = data.splitInfo ?? '';
  const values = [
    ...(additionalCharges !== undefined && additionalCharges !== null && additionalCharges !== '' ? [additionalCharges] : []),
    salt,
    status,
    ...(splitInfo ? [splitInfo] : []),
    '',
    '',
    '',
    '',
    '',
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
  const received = String(hash || '').toLowerCase();
  return received.length === expected.length
    && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(received));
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
