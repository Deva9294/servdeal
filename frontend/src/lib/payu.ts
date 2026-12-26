import api from './api';

type PayuPayload = {
  action: string;
  txnid: string;
  amount: string;
  [key: string]: string | undefined;
};

export type PayuIntentResult = {
  txnid: string;
  paymentId: string;
  amount: number;
  intentURIData: string;
  status: string;
};

/**
 * Starts UPI Intent through our authenticated backend. For txn_s2s_flow=4,
 * PayU responds with JSON; posting a hidden form from the browser would render
 * that JSON as a page instead of opening the customer's UPI app.
 */
export async function payWithPayU(options: {
  bookingId?: string;
  amount?: number;
  purpose?: 'booking' | 'wallet';
  description?: string;
  payuPayload?: PayuPayload;
}): Promise<PayuIntentResult> {
  let payload = options.payuPayload;

  if (!payload) {
    const { data } = await api.post('/payments/order', {
      bookingId: options.bookingId,
      amount: options.amount,
      purpose: options.purpose || 'booking',
    });
    payload = data.payu;
  }

  if (!payload?.txnid) {
    throw new Error('PayU payment initialization failed: transaction reference is missing.');
  }

  const { data } = await api.post('/payments/payu/intent', { txnid: payload.txnid });
  const intent = data?.data as PayuIntentResult | undefined;
  if (!intent?.intentURIData) {
    throw new Error('PayU did not return a valid UPI payment link.');
  }

  return intent;
}

export async function isPayuEnabled() {
  try {
    const { data } = await api.get('/payments/config');
    return Boolean(data.payu?.enabled && data.payu?.key);
  } catch {
    return false;
  }
}
