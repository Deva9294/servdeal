import crypto from 'crypto';
import Payment from '../models/Payment.js';
import Booking from '../models/Booking.js';
import Provider from '../models/Provider.js';
import Notification from '../models/Notification.js';
import User from '../models/User.js';
import { creditWallet, refundWalletForBooking } from './walletController.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';
import {
  buildPayuPayload,
  verifyPayuResponseHash,
  isPayuConfigured,
} from '../services/paymentService.js';
import { getBookingPaymentFailurePatch, PAYU_RETRYABLE_STATUSES } from '../services/paymentStateService.js';
import { creditProviderEarningForBooking } from '../services/providerEarningsService.js';
import { awardFirstPaidBookingReferral } from './referralController.js';
import { isBookingFullyPaidForReferral } from '../utils/referralEligibility.js';

// Create PayU order for a completed booking (post-service payment)
const pushPaymentTimeline = (booking, note) => {
  const exists = booking.timeline?.some((entry) => entry.note === note);
  if (!exists) booking.timeline.push({ status: 'paid', note });
};

/**
 * Dispatch a paid, still-pending booking to its already selected provider.
 * Both the authenticated verify endpoint and PayU callback can win the race,
 * so notification creation is idempotent and retries repair missed dispatches.
 */
const notifyCustomerPaymentSuccess = async (booking, payment, io) => {
  const paymentTitle = 'Payment Successful';
  const paymentMessage = `₹${payment.amount} paid for booking ${booking.bookingId}`;
  const paymentExists = await Notification.findOne({ user: payment.user, title: paymentTitle, message: paymentMessage }).select('_id').lean();
  if (!paymentExists) {
    await Notification.create({ user: payment.user, title: paymentTitle, message: paymentMessage, type: 'payment' });
  }
  if (payment.metadata?.paymentStage !== 'final') {
    const bookingTitle = 'Service Booked Successfully';
    const bookingMessage = `Your ${booking.category} booking ${booking.bookingId} is confirmed. Provider request has been sent.`;
    const bookingExists = await Notification.findOne({ user: payment.user, title: bookingTitle, message: bookingMessage }).select('_id').lean();
    if (!bookingExists) {
      await Notification.create({ user: payment.user, title: bookingTitle, message: bookingMessage, type: 'booking', metadata: { bookingId: String(booking._id) } });
    }
    io?.to(`user:${payment.user}`).emit('notification', { title: bookingTitle, message: bookingMessage, type: 'booking', bookingId: booking._id });
  }
  io?.to(`user:${payment.user}`).emit('notification', { title: paymentTitle, message: paymentMessage, type: 'payment' });
};

const reconcilePaidBooking = async (payment, io) => {
  if (payment.metadata?.purpose === 'wallet') return null;
  // Support legacy PayU records that store the booking reference on Payment.booking.
  const bookingId = payment.metadata?.bookingId || payment.booking;
  if (!bookingId) return null;
  const booking = await Booking.findById(bookingId);
  if (!booking) return null;
  if (payment.metadata?.paymentStage === 'final') {
    booking.finalPaymentStatus = 'paid';
  } else {
    booking.deletedAt = null;
    booking.deletedBy = null;
    booking.deletionReason = '';
    booking.advancePaymentStatus = 'paid';
    booking.paymentStatus = 'paid';
  }
  booking.payuTxnId = String(payment.gatewayPaymentId || booking.payuTxnId || '');
  pushPaymentTimeline(booking, payment.metadata?.paymentStage === 'final'
    ? 'Final balance received via PayU'
    : 'Advance payment received via PayU');
  await booking.save();
  if (payment.metadata?.paymentStage !== 'final') await dispatchPaidBookingToProvider(booking, io);
  await notifyCustomerPaymentSuccess(booking, payment, io);
  await creditProviderEarningForBooking(booking._id);
  if (isBookingFullyPaidForReferral(booking)) {
    await awardFirstPaidBookingReferral({ customerId: booking.customer, bookingId: booking._id, io });
  }
  return booking;
};

const dispatchPaidBookingToProvider = async (booking, io) => {
  if (!booking || booking.status !== 'pending' || booking.advancePaymentStatus !== 'paid') return false;
  if (!booking.provider) {
    console.error('[PayU dispatch] Paid pending booking has no assigned provider:', String(booking._id));
    return false;
  }
  const provider = await Provider.findById(booking.provider).select('user').lean();
  if (!provider?.user) {
    console.error('[PayU dispatch] Assigned provider record/user missing for booking:', String(booking._id));
    return false;
  }
  const title = 'New Paid Booking Request';
  const message = `New booking ${booking.bookingId} for ${booking.category}`;
  const existing = await Notification.findOne({
    user: provider.user,
    type: 'booking',
    title,
    message,
  }).select('_id').lean();
  if (!existing) {
    await Notification.create({
      user: provider.user, title, message, type: 'booking',
      metadata: { bookingId: String(booking._id), source: 'payu_payment_confirmation' },
    });
  }
  io?.to(`user:${provider.user}`).emit('booking:new', { bookingId: booking._id });
  return true;
};

const applyBookingPaymentFailure = async (payment) => {
  if (payment.metadata?.purpose !== 'booking') return null;
  const paymentStage = payment.metadata?.paymentStage || 'advance';
  const patch = getBookingPaymentFailurePatch(paymentStage);
  if (!patch) return null;

  const booking = await Booking.findById(payment.metadata?.bookingId);
  if (!booking) return null;
  if (paymentStage === 'advance' && (booking.advancePaymentStatus === 'paid' || booking.paymentStatus === 'paid')) return booking;
  if (paymentStage === 'final' && booking.finalPaymentStatus === 'paid') return booking;

  if (paymentStage === 'advance' && Number(booking.walletPaidAmount || 0) > 0) {
    await refundWalletForBooking({
      userId: payment.user,
      bookingId: booking._id,
      amount: booking.walletPaidAmount,
      reason: `Wallet refund for failed booking ${booking.bookingId}`,
    });
  }

  Object.assign(booking, patch);
  const note = paymentStage === 'final'
    ? 'Final PayU payment failed.'
    : 'Advance PayU payment failed; wallet contribution refunded where applicable.';
  booking.timeline ||= [];
  if (!booking.timeline.some((entry) => entry.note === note)) {
    booking.timeline.push({ status: booking.status, note });
  }
  await booking.save();
  const failureTitle = paymentStage === 'final' ? 'Final payment failed' : 'Booking payment failed';
  const failureMessage = paymentStage === 'final'
    ? `The remaining payment for ServDeal booking ${booking.bookingId} could not be confirmed. Please retry from your booking page.`
    : `Payment for ServDeal booking ${booking.bookingId} failed. Any wallet contribution was refunded where applicable.`;
  const failureNoticeExists = await Notification.exists({
    user: booking.customer, title: failureTitle, message: failureMessage,
  });
  if (!failureNoticeExists) {
    await Notification.create({
      user: booking.customer, title: failureTitle, message: failureMessage,
      type: 'payment', metadata: { bookingId: String(booking._id) },
    });
  }
  return booking;
};

// Initiate PayU's UPI Intent S2S request on the server. The browser must not
// navigate directly to /_payment for txn_s2s_flow=4 because PayU returns JSON.
export const initiatePayuIntent = catchAsync(async (req, res) => {
  const txnid = String(req.body?.txnid || '').trim();
  if (!txnid) throw new AppError('Payment transaction reference is required.', 400);
  if (!isPayuConfigured()) throw new AppError('PayU is not configured.', 503);

  const payment = await Payment.findOne({
    gateway: 'payu',
    gatewayOrderId: txnid,
    user: req.user._id,
    status: { $in: PAYU_RETRYABLE_STATUSES },
  });
  if (!payment) throw new AppError('An active payment for this account was not found.', 404);

  const user = await User.findById(req.user._id).select('name email phone');
  if (!user) throw new AppError('Customer account not found.', 404);

  const isWallet = payment.metadata?.purpose === 'wallet';
  const bookingId = payment.metadata?.bookingId || payment.booking;
  const booking = !isWallet && bookingId ? await Booking.findById(bookingId) : null;
  if (!isWallet && (!booking || String(booking.customer) !== String(req.user._id))) {
    throw new AppError('Booking payment does not belong to this customer.', 403);
  }

  const paymentStage = payment.metadata?.paymentStage || 'advance';
  const payuPayload = buildPayuPayload({
    amount: payment.amount,
    txnid: payment.gatewayOrderId,
    productinfo: isWallet
      ? 'ServDeal Wallet Top-up'
      : paymentStage === 'final'
        ? `Final balance for booking ${booking.bookingId}`
        : `Booking ${booking.bookingId}`,
    firstname: user.name || 'Customer',
    email: user.email || '',
    phone: user.phone || '',
    purpose: isWallet ? 'wallet' : paymentStage === 'final' ? 'booking_final' : 'booking',
    bookingId: booking ? String(booking._id) : undefined,
    paymentId: String(payment._id),
    clientIp: req.ip,
    deviceInfo: req.get('user-agent'),
  });

  const form = new URLSearchParams();
  for (const [key, value] of Object.entries(payuPayload)) {
    if (key !== 'action' && value !== undefined && value !== null && value !== '') {
      form.set(key, String(value));
    }
  }

  let gatewayResponse;
  try {
    const response = await fetch(payuPayload.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: AbortSignal.timeout(20000),
    });
    const raw = await response.text();
    try {
      gatewayResponse = JSON.parse(raw);
    } catch {
      console.error('[PayU intent] Gateway returned a non-JSON response.');
      throw new AppError('PayU could not start this UPI payment. Please try again later.', 502);
    }
    if (!response.ok) {
      console.error('[PayU intent] Gateway rejected the initiation request:', response.status);
      throw new AppError('PayU rejected the payment initiation request.', 502);
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('[PayU intent] Gateway request failed:', String(error?.name || 'NETWORK_ERROR'));
    throw new AppError('Unable to connect to PayU. Please try again in a moment.', 502);
  }

  const meta = gatewayResponse?.metaData || {};
  const result = gatewayResponse?.result || {};
  const intentURIData = String(result.intentURIData || '');
  const gatewayStatus = String(meta.txnStatus || meta.unmappedStatus || '').toLowerCase();
  if (!intentURIData || !['pending', 'initiated', 'success'].includes(gatewayStatus)) {
    console.error('[PayU intent] Gateway response did not contain a usable UPI intent.');
    throw new AppError('PayU did not return a valid UPI payment link. No payment has been confirmed.', 502);
  }

  payment.gatewayPaymentId = String(result.paymentId || payment.gatewayPaymentId || '');
  payment.metadata = {
    ...(payment.metadata || {}),
    payuReferenceId: String(meta.referenceId || ''),
    payuIntentStatus: gatewayStatus,
  };
  await payment.save();

  res.json({
    success: true,
    data: {
      txnid: payment.gatewayOrderId,
      paymentId: String(payment._id),
      amount: Number(payment.amount),
      intentURIData,
      status: gatewayStatus,
    },
  });
});

export const createOrder = catchAsync(async (req, res) => {
  const { bookingId, purpose = 'booking' } = req.body;

  // Wallet top-ups are standalone payments and do not require a booking.
  if (purpose === 'wallet') {
    const amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount < 1 || amount > 100000) {
      throw new AppError('Enter a wallet top-up amount between ₹1 and ₹1,00,000.', 400);
    }
    if (!isPayuConfigured()) throw new AppError('PayU is not configured', 503);
    const payment = await Payment.create({
      user: req.user._id,
      amount: Math.round(amount * 100) / 100,
      gateway: 'payu',
      gatewayOrderId: 'WAL-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10),
      status: 'created',
      invoiceNumber: 'WAL-INV-' + Date.now(),
      metadata: { purpose: 'wallet' },
    });
    const payuPayload = buildPayuPayload({
      amount: payment.amount,
      txnid: payment.gatewayOrderId,
      productinfo: 'ServDeal Wallet Top-up',
      firstname: req.user.name || 'Customer',
      email: req.user.email || '',
      phone: req.user.phone || '',
      purpose: 'wallet',
      paymentId: String(payment._id),
      clientIp: req.ip,
      deviceInfo: req.get('user-agent'),
    });
    return res.json({ success: true, gateway: 'payu', paymentId: payment._id, amount: payment.amount, payu: payuPayload });
  }

  if (!bookingId) throw new AppError('bookingId is required', 400);

  const booking = await Booking.findById(bookingId);
  if (!booking) throw new AppError('Booking not found', 404);
  if (String(booking.customer) !== String(req.user._id)) {
    throw new AppError('Not your booking', 403);
  }
  if (booking.status !== 'completed') {
    throw new AppError('Final payment is available after the service is completed.', 400);
  }
  if (booking.status === 'cancelled') {
    throw new AppError('Booking is cancelled', 400);
  }

  const advancePaid = booking.advancePaymentStatus === 'paid' || booking.paymentStatus === 'paid';
  if (!advancePaid) throw new AppError('Booking advance payment is not confirmed.', 400);

  const finalAlreadyPaid = booking.finalPaymentStatus === 'paid'
    || await Payment.exists({ booking: booking._id, status: 'paid', 'metadata.paymentStage': 'final' });
  if (finalAlreadyPaid) throw new AppError('Final payment already completed for this booking.', 400);

  const totalAmount = Number(booking.finalAmount ?? booking.estimatedAmount ?? 0);
  const advanceAmount = Number(booking.advanceAmount || 0);
  const payAmount = Math.round(Math.max(0, totalAmount - advanceAmount) * 100) / 100;
  if (payAmount < 1) throw new AppError('No outstanding balance remains for this booking.', 400);
  if (!isPayuConfigured()) throw new AppError('PayU is not configured', 503);

  const pendingPayment = await Payment.findOne({
    booking: booking._id,
    status: 'created',
    'metadata.paymentStage': 'final',
  }).sort('-createdAt');

  const payment = pendingPayment || await Payment.create({
    booking: booking._id,
    user: req.user._id,
    amount: payAmount,
    gateway: 'payu',
    gatewayOrderId: `ORD-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    status: 'created',
    invoiceNumber: `INV-${Date.now()}`,
    metadata: { purpose: 'booking', paymentStage: 'final', bookingId: String(booking._id) },
  });

  if (Number(payment.amount).toFixed(2) !== payAmount.toFixed(2)) {
    throw new AppError('A previous payment attempt has a different balance. Contact support before retrying.', 409);
  }

  const payuPayload = buildPayuPayload({
    amount: payAmount,
    txnid: payment.gatewayOrderId,
    productinfo: `Final balance for booking ${booking.bookingId}`,
    firstname: req.user.name || 'Customer',
    email: req.user.email || '',
    phone: req.user.phone || '',
    purpose: 'booking_final',
    bookingId: String(booking._id),
    paymentId: String(payment._id),
    clientIp: req.ip,
    deviceInfo: req.get('user-agent'),
  });

  res.json({
    success: true,
    gateway: 'payu',
    paymentId: payment._id,
    bookingId: booking._id,
    amount: payAmount,
    payu: payuPayload,
  });
});


const mobileCheckoutSecret = () => process.env.JWT_SECRET || process.env.PAYU_MERCHANT_SALT || process.env.PAYU_SALT || '';

const signMobileCheckoutTicket = (encoded) => crypto
  .createHmac('sha256', mobileCheckoutSecret())
  .update(encoded)
  .digest('hex');

export const createMobilePayuCheckoutTicket = catchAsync(async (req, res) => {
  const paymentId = String(req.body?.paymentId || '').trim();
  if (!paymentId) throw new AppError('paymentId is required', 400);
  if (!mobileCheckoutSecret()) throw new AppError('Secure mobile checkout is not configured.', 503);

  const payment = await Payment.findOne({
    _id: paymentId,
    user: req.user._id,
    gateway: 'payu',
    status: 'created',
  });
  if (!payment || payment.metadata?.purpose !== 'booking') {
    throw new AppError('An active PayU booking payment was not found.', 404);
  }
  const bookingId = payment.metadata?.bookingId || payment.booking;
  const booking = bookingId ? await Booking.findById(bookingId) : null;
  if (!booking || String(booking.customer) !== String(req.user._id)) {
    throw new AppError('Booking payment does not belong to this customer.', 403);
  }
  const user = await User.findById(req.user._id).select('name email phone');
  if (!user) throw new AppError('Customer account not found.', 404);

  const payu = buildPayuPayload({
    amount: payment.amount,
    txnid: payment.gatewayOrderId,
    productinfo: payment.metadata?.paymentStage === 'final'
      ? `Final balance for booking ${booking.bookingId}`
      : `Booking ${booking.bookingId}`,
    firstname: user.name || 'Customer',
    email: user.email || '',
    phone: user.phone || '',
    purpose: payment.metadata?.paymentStage === 'final' ? 'booking_final' : 'booking',
    bookingId: String(booking._id),
    paymentId: String(payment._id),
    clientIp: req.ip,
    deviceInfo: req.get('user-agent'),
  });

  const ticketData = {
    paymentId: String(payment._id),
    userId: String(req.user._id),
    expiresAt: Date.now() + 5 * 60 * 1000,
    payu,
  };
  const encoded = Buffer.from(JSON.stringify(ticketData)).toString('base64url');
  const ticket = `${encoded}.${signMobileCheckoutTicket(encoded)}`;
  const baseUrl = String(process.env.SERVER_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  res.json({
    success: true,
    data: {
      checkoutUrl: `${baseUrl}/api/v1/payments/payu/mobile-checkout?ticket=${encodeURIComponent(ticket)}`,
      expiresInSeconds: 300,
    },
  });
});

export const mobilePayuCheckoutPage = catchAsync(async (req, res) => {
  const ticket = String(req.query.ticket || '');
  const [encoded, signature, extra] = ticket.split('.');
  if (!encoded || !signature || extra || !mobileCheckoutSecret()) {
    throw new AppError('Invalid or expired mobile checkout link.', 400);
  }
  const expected = signMobileCheckoutTicket(encoded);
  const receivedBuffer = Buffer.from(signature, 'hex');
  const expectedBuffer = Buffer.from(expected, 'hex');
  if (receivedBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(receivedBuffer, expectedBuffer)) {
    throw new AppError('Invalid or expired mobile checkout link.', 400);
  }

  let data;
  try {
    data = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    throw new AppError('Invalid mobile checkout ticket.', 400);
  }
  if (!data.expiresAt || data.expiresAt < Date.now() || data.expiresAt > Date.now() + 5 * 60 * 1000 + 5000) {
    throw new AppError('This checkout link has expired. Return to ServDeal and retry payment.', 410);
  }
  const payment = await Payment.findOne({
    _id: data.paymentId,
    user: data.userId,
    gateway: 'payu',
    status: 'created',
  }).select('_id amount gatewayOrderId');
  if (!payment || Number(payment.amount).toFixed(2) !== Number(data.payu?.amount).toFixed(2)
    || String(payment.gatewayOrderId) !== String(data.payu?.txnid)) {
    throw new AppError('This payment is no longer available. Refresh your booking and retry.', 409);
  }

  const action = String(data.payu?.action || '');
  if (!/^https:\/\/[^/]+\/_payment$/i.test(action)) {
    throw new AppError('PayU checkout URL is invalid.', 503);
  }
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));
  const fields = Object.entries(data.payu)
    .filter(([key, value]) => key !== 'action' && value !== undefined && value !== null)
    .map(([key, value]) => `<input type="hidden" name="${escapeHtml(key)}" value="${escapeHtml(value)}">`)
    .join('');
  res.set({
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': `default-src 'none'; form-action ${new URL(action).origin}; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'`,
  });
  res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Secure ServDeal Payment</title><style>body{font-family:system-ui,sans-serif;background:#f6f7f9;color:#10264a;display:grid;min-height:100vh;place-items:center;margin:0}.card{background:white;padding:28px;border-radius:18px;max-width:360px;text-align:center;box-shadow:0 8px 30px #10264a18}button{background:#ff7a00;color:white;border:0;border-radius:10px;padding:13px 22px;font-weight:700}</style></head><body><main class="card"><h2>Secure ServDeal Payment</h2><p>Connecting to PayU securely. Do not close this page.</p><form id="payu-form" method="post" action="${escapeHtml(action)}">${fields}<button type="submit">Continue to PayU</button></form></main><script>document.getElementById('payu-form').submit();</script></body></html>`);
});

// Verify PayU payment (API endpoint after redirect)
export const verifyPayment = catchAsync(async (req, res) => {
  const valid = verifyPayuResponseHash(req.body);
  if (!valid) throw new AppError('Payment verification failed — invalid signature', 400);

  const { txnid, mihpayid, status, amount } = req.body;
  let payment = await Payment.findOne({ gatewayOrderId: String(txnid) });
  if (!payment) throw new AppError('Payment record not found', 404);
  if (Number(amount).toFixed(2) !== Number(payment.amount).toFixed(2)) {
    throw new AppError('Payment amount does not match the order.', 400);
  }

  // UPI QR/collect payments can report pending while the payer's UPI app or bank
  // is still processing. Keep the payment retryable and let the success page poll.
  if (payment.status !== 'paid' && ['pending', 'initiated', 'in_progress'].includes(String(status || '').toLowerCase())) {
    return res.status(202).json({ success: true, pending: true, status, payment });
  }

  if (String(status || '').toLowerCase() !== 'success') {
    const failedPayment = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $in: PAYU_RETRYABLE_STATUSES } },
      { $set: { status: 'failed', gatewayPaymentId: String(mihpayid || '') } },
      { returnDocument: 'after' }
    );
    if (!failedPayment) {
      const latest = await Payment.findById(payment._id);
      if (latest?.status === 'paid') {
        return res.json({ success: true, data: { payment: latest }, ignoredFailureCallback: true });
      }
      return res.json({ success: false, status: latest?.status || status, payment: latest });
    }
    await applyBookingPaymentFailure(failedPayment);
    return res.json({ success: false, status, payment: failedPayment });
  }

  if (payment.status !== 'paid') {
    const claimed = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $in: PAYU_RETRYABLE_STATUSES } },
      { $set: { status: 'paid', gatewayPaymentId: String(mihpayid || '') } },
      { returnDocument: 'after' }
    );
    if (!claimed) {
      const latest = await Payment.findById(payment._id);
      if (latest?.status !== 'paid') throw new AppError('Payment could not be confirmed.', 409);
      payment = latest;
    } else {
      payment = claimed;
    }
  }

  if (payment.metadata?.purpose === 'wallet') {
    const walletResult = await creditWallet({
      userId: payment.user, paymentId: payment._id, amount: Number(payment.amount),
      gateway: 'payu', gatewayOrderId: payment.gatewayOrderId, gatewayPaymentId: String(mihpayid || ''),
      description: 'Wallet top-up via PayU', processedBy: 'payu_verify', ip: req.ip, userAgent: req.get('user-agent'),
    });
    return res.json({ success: true, data: { payment, wallet: walletResult } });
  }

  const booking = await reconcilePaidBooking(payment, req.app.get('io'));
  if (!booking) throw new AppError('Booking not found', 404);

  res.json({ success: true, data: { booking, payment } });
});


/**
 * Customer-facing automatic PayU reconciliation.
 * PayU UPI intent may return pending first; this endpoint polls PayU's
 * server-to-server verify_payment API and dispatches only after exact SUCCESS.
 */
export const verifyBookingPaymentStatus = catchAsync(async (req, res) => {
  const booking = await Booking.findOne({ _id: req.params.bookingId, customer: req.user._id });
  if (!booking) throw new AppError('Booking not found', 404);
  let payment = await Payment.findOne({
    gateway: 'payu', user: req.user._id,
    $or: [{ booking: booking._id }, { 'metadata.bookingId': String(booking._id) }],
    'metadata.paymentStage': { $in: ['advance', null] },
  }).sort({ createdAt: -1 });
  if (!payment) return res.json({ success: true, pending: true, status: 'payment_record_not_found', booking });
  if (payment.status !== 'paid') {
    const key = process.env.PAYU_MERCHANT_KEY || process.env.PAYU_KEY;
    const salt = process.env.PAYU_MERCHANT_SALT || process.env.PAYU_SALT;
    if (!key || !salt) throw new AppError('PayU merchant credentials are not configured.', 503);
    const command = 'verify_payment';
    const txnid = String(payment.gatewayOrderId);
    const hash = crypto.createHash('sha512').update([key, command, txnid, salt].join('|')).digest('hex');
    const configuredBase = String(process.env.PAYU_BASE_URL || '').toLowerCase();
    const isTest = process.env.PAYU_ENV === 'sandbox' || configuredBase.includes('test.payu.in');
    const endpoint = isTest ? 'https://test.payu.in/merchant/postservice.php?form=2' : 'https://info.payu.in/merchant/postservice.php?form=2';
    const form = new URLSearchParams({ key, command, var1: txnid, hash });
    const gatewayResponse = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form.toString(), signal: AbortSignal.timeout(12000) });
    if (!gatewayResponse.ok) throw new AppError('PayU verification service is temporarily unavailable.', 502);
    const result = await gatewayResponse.json();
    const detail = result?.transaction_details?.[txnid];
    const gatewayStatus = String(detail?.status || 'pending').toLowerCase();
    if (gatewayStatus === 'success') {
      const verifiedAmount = Number(detail.amount ?? detail.transaction_amount);
      if (!Number.isFinite(verifiedAmount) || verifiedAmount.toFixed(2) !== Number(payment.amount).toFixed(2)) throw new AppError('PayU verified amount does not match the booking payment.', 409);
      const claimed = await Payment.findOneAndUpdate({ _id: payment._id, status: { $in: PAYU_RETRYABLE_STATUSES } }, { $set: { status: 'paid', gatewayPaymentId: String(detail.mihpayid || '') } }, { returnDocument: 'after' });
      payment = claimed || await Payment.findById(payment._id);
      if (payment?.status !== 'paid') throw new AppError('Payment state changed during verification. Please retry.', 409);
    } else if (['failure', 'failed', 'cancelled'].includes(gatewayStatus)) {
      const failed = await Payment.findOneAndUpdate({ _id: payment._id, status: { $in: PAYU_RETRYABLE_STATUSES } }, { $set: { status: 'failed', gatewayPaymentId: String(detail?.mihpayid || '') } }, { returnDocument: 'after' });
      if (failed) await applyBookingPaymentFailure(failed);
      return res.json({ success: false, pending: false, status: gatewayStatus, booking });
    } else {
      return res.json({ success: true, pending: true, status: gatewayStatus, booking });
    }
  }
  const reconciledBooking = await reconcilePaidBooking(payment, req.app.get('io'));
  if (!reconciledBooking) throw new AppError('PayU confirmed payment, but booking could not be updated.', 409);
  const populatedBooking = await Booking.findById(reconciledBooking._id).populate('service', 'name slug icon').populate({ path: 'provider', select: 'fullName shopName profilePicture phone currentLocation' });
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  return res.json({ success: true, pending: false, status: 'success', booking: populatedBooking, payment: { status: payment.status, amount: payment.amount, gatewayPaymentId: payment.gatewayPaymentId } });
});
/**
 * Admin-triggered server-to-server PayU reconciliation.
 * Never trusts a screenshot or browser callback: PayU's verify_payment API
 * must report success and the exact stored amount before any records are marked paid.
 */
export const reconcileBookingPayment = catchAsync(async (req, res) => {
  const { bookingId } = req.params;
  const booking = await Booking.findOne({
    $or: [{ bookingId: String(bookingId) }, ...(String(bookingId).match(/^[a-f\\d]{24}$/i) ? [{ _id: bookingId }] : [])],
  });
  if (!booking) throw new AppError('Booking not found', 404);

  // Prefer the payment linked to this booking. Older PayU integrations sometimes
  // persisted the PayU mihpayid but omitted the Booking reference/metadata link.
  // In that case, let an admin supply the PayU transaction ID and locate the
  // existing payment by gatewayPaymentId; never create or fabricate a payment.
  const suppliedPayuTransactionId = String(
    req.body?.payuTransactionId || req.body?.mihpayid || req.query?.payuTransactionId || ''
  ).trim();
  let payment = await Payment.findOne({
    gateway: 'payu',
    $or: [{ booking: booking._id }, { 'metadata.bookingId': String(booking._id) }],
  }).sort({ createdAt: -1 });

  if (!payment && suppliedPayuTransactionId) {
    // Legacy callback records can contain mihpayid without a booking reference.
    // Search by the supplied PayU transaction ID, then bind only an unambiguous
    // record belonging to this customer and matching this booking's payment amount.
    const candidates = await Payment.find({
      gateway: 'payu',
      gatewayPaymentId: suppliedPayuTransactionId,
    }).sort({ createdAt: -1 }).limit(10);

    const expectedAmounts = [
      booking.onlinePaidAmount,
      booking.advanceAmount,
      booking.estimatedAmount,
    ].map(Number).filter((value) => Number.isFinite(value) && value > 0);

    const matchingCandidates = candidates.filter((candidate) => {
      const sameCustomer = String(candidate.user) === String(booking.customer);
      const unlinkedOrSameBooking = (!candidate.booking || String(candidate.booking) === String(booking._id))
        && (!candidate.metadata?.bookingId || String(candidate.metadata.bookingId) === String(booking._id));
      const matchingAmount = expectedAmounts.some((value) => value.toFixed(2) === Number(candidate.amount).toFixed(2));
      const bookingPayment = !candidate.metadata?.purpose || candidate.metadata?.purpose === 'booking';
      return sameCustomer && unlinkedOrSameBooking && matchingAmount && bookingPayment;
    });

    if (matchingCandidates.length > 1) {
      throw new AppError('More than one PayU record matches this transaction ID and booking. Manual payment audit is required.', 409);
    }
    payment = matchingCandidates[0] || null;
  }

  if (!payment) {
    return res.status(404).json({
      success: false,
      code: 'PAYMENT_RECORD_NOT_FOUND',
      message: suppliedPayuTransactionId
        ? 'No stored PayU payment matches this booking and supplied PayU transaction ID. No booking or payment state was changed.'
        : 'No PayU payment record is linked to this booking. Supply the PayU transaction ID from the PayU dashboard to search legacy payment records.',
      bookingId: booking.bookingId,
      searchedByPayuTransactionId: Boolean(suppliedPayuTransactionId),
    });
  }
  if (payment.gateway !== 'payu' || !payment.gatewayOrderId) {
    throw new AppError('Linked payment is not a verifiable PayU transaction.', 409);
  }
  if (payment.status === 'refunded') throw new AppError('This payment is already marked refunded.', 409);

  const key = process.env.PAYU_MERCHANT_KEY || process.env.PAYU_KEY;
  const salt = process.env.PAYU_MERCHANT_SALT || process.env.PAYU_SALT;
  if (!key || !salt) throw new AppError('PayU merchant credentials are not configured.', 503);

  const command = 'verify_payment';
  const txnid = String(payment.gatewayOrderId);
  const hash = crypto.createHash('sha512').update([key, command, txnid, salt].join('|')).digest('hex');
  const configuredBase = String(process.env.PAYU_BASE_URL || '').toLowerCase();
  const isTest = process.env.PAYU_ENV === 'sandbox' || configuredBase.includes('test.payu.in');
  const endpoint = isTest
    ? 'https://test.payu.in/merchant/postservice.php?form=2'
    : 'https://info.payu.in/merchant/postservice.php?form=2';

  const form = new URLSearchParams({ key, command, var1: txnid, hash });
  const gatewayResponse = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
    signal: AbortSignal.timeout(15000),
  });
  if (!gatewayResponse.ok) throw new AppError('PayU verification service is temporarily unavailable.', 502);
  const result = await gatewayResponse.json();
  const detail = result?.transaction_details?.[txnid];
  if (!detail || String(detail.status || '').toLowerCase() !== 'success') {
    return res.status(409).json({
      success: false,
      code: 'PAYU_NOT_SUCCESS',
      message: 'PayU has not confirmed this transaction as successful. Booking remains unchanged.',
      gatewayStatus: detail?.status || 'not_found',
      bookingId: booking.bookingId,
      paymentStatus: payment.status,
    });
  }

  const verifiedAmount = Number(detail.amount ?? detail.transaction_amount);
  if (!Number.isFinite(verifiedAmount) || verifiedAmount.toFixed(2) !== Number(payment.amount).toFixed(2)) {
    throw new AppError('PayU verified amount does not match the stored order. No booking update was made.', 409);
  }

  // Attach a verified legacy payment to the booking only after PayU confirms
  // its status and exact amount. This makes subsequent retries idempotent.
  if (!payment.booking && !payment.metadata?.bookingId) {
    payment.booking = booking._id;
    payment.metadata = {
      ...(payment.metadata || {}),
      purpose: 'booking',
      bookingId: String(booking._id),
      paymentStage: payment.metadata?.paymentStage || 'advance',
    };
    await payment.save();
  }

  let paidPayment = payment;
  if (payment.status !== 'paid') {
    paidPayment = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $in: PAYU_RETRYABLE_STATUSES } },
      { $set: { status: 'paid', gatewayPaymentId: String(detail.mihpayid || '') } },
      { returnDocument: 'after' }
    );
    if (!paidPayment) paidPayment = await Payment.findById(payment._id);
    if (paidPayment?.status !== 'paid') throw new AppError('Payment state changed during reconciliation. Retry safely.', 409);
  }

  const reconciledBooking = await reconcilePaidBooking(paidPayment, req.app.get('io'));
  if (!reconciledBooking) throw new AppError('PayU confirmed payment, but linked booking could not be reconciled.', 409);

  return res.json({
    success: true,
    message: 'PayU independently confirmed the payment; booking and provider dispatch were reconciled.',
    bookingId: reconciledBooking.bookingId,
    payment: {
      status: paidPayment.status,
      amount: paidPayment.amount,
      gatewayOrderId: paidPayment.gatewayOrderId,
      gatewayPaymentId: paidPayment.gatewayPaymentId,
    },
    booking: {
      status: reconciledBooking.status,
      paymentStatus: reconciledBooking.paymentStatus,
      advancePaymentStatus: reconciledBooking.advancePaymentStatus,
    },
  });
});

// PayU webhook / callback handler
export const payuCallback = catchAsync(async (req, res) => {
  const payload = req.method === 'GET' ? req.query : req.body;
  const valid = verifyPayuResponseHash(payload);
  const clientUrl = String(process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const { status, txnid, mihpayid } = payload;

  if (!valid) {
    return res.redirect(`${clientUrl}/dashboard?payment=failed`);
  }

  const payment = await Payment.findOne({ gatewayOrderId: String(txnid) });
  if (!payment) {
    return res.redirect(`${clientUrl}/dashboard?payment=failed`);
  }

  // A valid PayU hash is necessary but also bind the callback to the exact stored amount.
  if (Number(payload.amount).toFixed(2) !== Number(payment.amount).toFixed(2)) {
    return res.redirect(`${clientUrl}/dashboard?payment=failed`);
  }

  // Pending UPI QR/collect results are not failures. Do not refund the wallet or
  // mark the booking failed while the bank/UPI app is still processing.
  if (['pending', 'initiated', 'in_progress'].includes(String(status || '').toLowerCase())) {
    if (payment.metadata?.purpose === 'wallet') {
      return res.redirect(`${clientUrl}/dashboard/wallet?payment=pending`);
    }
    const pendingBookingId = payment.metadata?.bookingId || payment.booking;
    return pendingBookingId
      ? res.redirect(`${clientUrl}/dashboard/bookings/success/${pendingBookingId}?payment=pending`)
      : res.redirect(`${clientUrl}/dashboard?payment=pending`);
  }

  // PayU may retry callbacks. Do not duplicate booking notifications or timeline events.
  if (payment.status === 'paid') {
    if (payment.metadata?.purpose === 'wallet') {
      await creditWallet({ userId: payment.user, paymentId: payment._id, amount: Number(payment.amount), gateway: 'payu', gatewayOrderId: payment.gatewayOrderId, gatewayPaymentId: String(mihpayid || payment.gatewayPaymentId || ''), description: 'Wallet top-up via PayU', processedBy: 'payu_callback_retry', ip: req.ip, userAgent: req.get('user-agent') });
      return res.redirect(clientUrl + '/dashboard/wallet?payment=success');
    }
    const existingBooking = await reconcilePaidBooking(payment, req.app.get('io'));
    if (existingBooking) {
      return res.redirect(`${clientUrl}/dashboard/bookings/success/${existingBooking._id}`);
    }
    return res.redirect(`${clientUrl}/dashboard?payment=failed`);
  }

  if (!['success', 'failure', 'failed', 'cancelled'].includes(String(status || '').toLowerCase())) {
    const pendingBookingId = payment.metadata?.bookingId || payment.booking;
    return pendingBookingId
      ? res.redirect(`${clientUrl}/dashboard/bookings/success/${pendingBookingId}?payment=pending`)
      : res.redirect(`${clientUrl}/dashboard?payment=pending`);
  }

  if (String(status).toLowerCase() !== 'success') {
    const failedPayment = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $in: PAYU_RETRYABLE_STATUSES } },
      { $set: { status: 'failed', gatewayPaymentId: String(mihpayid || '') } },
      { returnDocument: 'after' }
    );
    if (!failedPayment) {
      const latest = await Payment.findById(payment._id);
      if (latest?.status === 'paid') {
        if (payment.metadata?.purpose === 'wallet') {
          await creditWallet({
            userId: payment.user, paymentId: payment._id, amount: Number(payment.amount),
            gateway: 'payu', gatewayOrderId: payment.gatewayOrderId,
            gatewayPaymentId: String(mihpayid || latest.gatewayPaymentId || ''),
            description: 'Wallet top-up via PayU', processedBy: 'payu_callback_failure_race',
            ip: req.ip, userAgent: req.get('user-agent'),
          });
          return res.redirect(`${clientUrl}/dashboard/wallet?payment=success`);
        }
        const paidBooking = await reconcilePaidBooking(latest, req.app.get('io'));
        return paidBooking
          ? res.redirect(`${clientUrl}/dashboard/bookings/success/${paidBooking._id}`)
          : res.redirect(`${clientUrl}/dashboard?payment=failed`);
      }
      return res.redirect(`${clientUrl}/dashboard?payment=failed`);
    }
    await applyBookingPaymentFailure(failedPayment);
    return res.redirect(`${clientUrl}/dashboard?payment=failed`);
  }

  const claimedPayment = await Payment.findOneAndUpdate(
    { _id: payment._id, status: { $in: PAYU_RETRYABLE_STATUSES } },
    { $set: { status: 'paid', gatewayPaymentId: String(mihpayid || '') } },
    { returnDocument: 'after' }
  );

  // Another concurrent callback may have completed this transaction first.
  if (!claimedPayment) {
    const latestPayment = await Payment.findById(payment._id);
    if (latestPayment?.status === 'paid' && payment.metadata?.purpose === 'wallet') {
      await creditWallet({ userId: payment.user, paymentId: payment._id, amount: Number(payment.amount), gateway: 'payu', gatewayOrderId: payment.gatewayOrderId, gatewayPaymentId: String(mihpayid || latestPayment.gatewayPaymentId || ''), description: 'Wallet top-up via PayU', processedBy: 'payu_callback_race', ip: req.ip, userAgent: req.get('user-agent') });
      return res.redirect(clientUrl + '/dashboard/wallet?payment=success');
    }
    const existingBooking = latestPayment?.status === 'paid'
      ? await reconcilePaidBooking(latestPayment, req.app.get('io'))
      : null;
    return existingBooking
      ? res.redirect(`${clientUrl}/dashboard/bookings/success/${existingBooking._id}`)
      : res.redirect(`${clientUrl}/dashboard?payment=failed`);
  }

  if (String(status || '').toLowerCase() === 'success') {
    if (payment.metadata?.purpose === 'wallet') {
      await creditWallet({ userId: payment.user, paymentId: payment._id, amount: Number(payment.amount), gateway: 'payu', gatewayOrderId: payment.gatewayOrderId, gatewayPaymentId: String(mihpayid || ''), description: 'Wallet top-up via PayU', processedBy: 'payu_callback', ip: req.ip, userAgent: req.get('user-agent') });
      return res.redirect(clientUrl + '/dashboard/wallet?payment=success');
    }
    const booking = await Booking.findByIdAndUpdate(
      payment.metadata?.bookingId,
      { paymentStatus: 'paid', payuTxnId: String(mihpayid) },
      { returnDocument: 'after' }
    );
    if (booking) {
      if (payment.metadata?.paymentStage !== 'final') {
        // Restore a hidden failed booking if PayU later confirms the payment.
        booking.deletedAt = null;
        booking.deletedBy = null;
        booking.deletionReason = '';
      }
      if (payment.metadata?.paymentStage === 'final') {
        booking.finalPaymentStatus = 'paid';
      } else {
        booking.advancePaymentStatus = 'paid';
        booking.paymentStatus = 'paid';
      }
      if (payment.metadata?.paymentStage !== 'final') {
        await dispatchPaidBookingToProvider(booking, req.app.get('io'));
      }
      booking.timeline ||= [];
      pushPaymentTimeline(booking, 'Payment received via PayU callback');
      await booking.save();
      await creditProviderEarningForBooking(booking._id);
      const io = req.app.get('io');
      await notifyCustomerPaymentSuccess(booking, payment, io);
      return res.redirect(`${clientUrl}/dashboard/bookings/success/${booking._id}`);
    }
  }

  return res.redirect(`${clientUrl}/dashboard?payment=failed`);
});

export const getConfig = catchAsync(async (req, res) => {
  res.json({
    success: true,
    payu: {
      enabled: isPayuConfigured(),
      env: process.env.PAYU_ENV || (process.env.PAYU_BASE_URL?.includes('secure.payu.in') && !process.env.PAYU_BASE_URL?.includes('test.payu.in') ? 'production' : 'sandbox'),
      key: process.env.PAYU_MERCHANT_KEY || process.env.PAYU_KEY || null,
    },
  });
});
