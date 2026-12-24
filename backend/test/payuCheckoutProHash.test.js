import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { buildPayuCheckoutProStaticHashes, buildPayuVerifyPaymentHash, generatePayuCheckoutProHash, verifyPayuTransaction, verifyPayuResponseHash } from '../src/services/paymentService.js';

const previousKey = process.env.PAYU_MERCHANT_KEY;
const previousSalt = process.env.PAYU_MERCHANT_SALT;
process.env.PAYU_MERCHANT_KEY = 'merchant-test-key';
process.env.PAYU_MERCHANT_SALT = 'merchant-test-salt';

const payment = {
  gateway: 'payu',
  status: 'created',
  gatewayOrderId: 'SDORDER123',
  amount: 299.00,
};

test('CheckoutPro payment hash is generated server-side and bound to stored order and amount', () => {
  const input = 'merchant-test-key|SDORDER123|299.00|ServDeal booking|customer@example.com|||||';
  const actual = generatePayuCheckoutProHash({ hashName: 'payment', hashString: input, payment, expectedEmail: 'customer@example.com' });
  const expected = crypto.createHash('sha512').update(input + 'merchant-test-salt').digest('hex');
  assert.equal(actual, expected);
});


test('CheckoutPro accepts the SDK payment hash when first name precedes email', () => {
  const input = 'merchant-test-key|SDORDER123|299.00|ServDeal booking|Customer Name|customer@example.com|||||';
  const actual = generatePayuCheckoutProHash({ hashName: 'payment', hashString: input, payment, expectedEmail: 'customer@example.com' });
  const expected = crypto.createHash('sha512').update(input + 'merchant-test-salt').digest('hex');
  assert.equal(actual, expected);
});

test('CheckoutPro static VAS and payment-detail hashes are generated on the server', () => {
  const actual = buildPayuCheckoutProStaticHashes({ email: 'customer@example.com' });
  const expectedVas = crypto.createHash('sha512')
    .update('merchant-test-key|vas_for_mobile_sdk|default|merchant-test-salt').digest('hex');
  const expectedDetails = crypto.createHash('sha512')
    .update('merchant-test-key|payment_related_details_for_mobile_sdk|merchant-test-key:customer@example.com|merchant-test-salt').digest('hex');
  assert.equal(actual.vasForMobileSdkHash, expectedVas);
  assert.equal(actual.paymentRelatedDetailsHash, expectedDetails);
});

test('CheckoutPro payment hash rejects a different transaction ID', () => {
  const input = 'merchant-test-key|OTHERORDER|299.00|ServDeal booking|customer@example.com|||||';
  assert.throws(() => generatePayuCheckoutProHash({ hashName: 'payment', hashString: input, payment }), /does not match/);
});

test('CheckoutPro payment hash rejects a different amount', () => {
  const input = 'merchant-test-key|SDORDER123|1.00|ServDeal booking|customer@example.com|||||';
  assert.throws(() => generatePayuCheckoutProHash({ hashName: 'payment', hashString: input, payment }), /does not match/);
});

test('CheckoutPro rejects unknown hash names and mismatched merchant key', () => {
  assert.throws(() => generatePayuCheckoutProHash({ hashName: 'arbitraryHash', hashString: 'merchant-test-key|x', payment }), /Unsupported/);
  assert.throws(() => generatePayuCheckoutProHash({ hashName: 'getBinInfo', hashString: 'wrong-key|command|value', payment }), /merchant key/);
});


test('CheckoutPro payment hash rejects a different customer email', () => {
  const input = 'merchant-test-key|SDORDER123|299.00|ServDeal booking|attacker@example.com|||||';
  assert.throws(() => generatePayuCheckoutProHash({ hashName: 'payment', hashString: input, payment, expectedEmail: 'customer@example.com' }), /does not match/);
});

test('CheckoutPro does not accept client-selected postSalt for disabled split settlements', () => {
  assert.throws(() => generatePayuCheckoutProHash({
    hashName: 'getBinInfo',
    hashString: 'merchant-test-key|command|value',
    payment,
    postSalt: 'attacker-controlled',
  }), /postSalt is not enabled/);
});

test('CheckoutPro rejects paid payments and unsupported hash versions', () => {
  assert.throws(() => generatePayuCheckoutProHash({ hashName: 'getBinInfo', hashString: 'merchant-test-key|command|value', payment: { ...payment, status: 'paid' } }), /pending PayU payment/);
  assert.throws(() => generatePayuCheckoutProHash({ hashName: 'getBinInfo', hashString: 'merchant-test-key|command|value', payment, hashType: 'V3' }), /hash version/);
});

test('CheckoutPro V2 uses HMAC-SHA256 with the merchant salt as key', () => {
  const input = 'merchant-test-key|SDORDER123|299.00|ServDeal booking|customer@example.com';
  const actual = generatePayuCheckoutProHash({ hashName: 'payment', hashString: input, payment, hashType: 'V2' });
  const expected = crypto.createHmac('sha256', 'merchant-test-salt').update(input).digest('hex');
  assert.equal(actual, expected);
});


test('CheckoutPro payment hash rejects transaction IDs with punctuation', () => {
  const input = 'merchant-test-key|SD-ORDER-123|299.00|ServDeal booking|customer@example.com|||||';
  assert.throws(() => generatePayuCheckoutProHash({ hashName: 'payment', hashString: input, payment: { ...payment, gatewayOrderId: 'SD-ORDER-123' } }), /does not match/);
});


test('PayU Verify Payment API hash is generated from key, command, txnid and salt', () => {
  const actual = buildPayuVerifyPaymentHash('SDORDER123');
  const expected = crypto.createHash('sha512')
    .update('merchant-test-key|verify_payment|SDORDER123|merchant-test-salt').digest('hex');
  assert.equal(actual, expected);
  assert.throws(() => buildPayuVerifyPaymentHash('SD-ORDER-123'), /Invalid PayU transaction reference/);
});


test('PayU reconciliation calls the test Verify Payment API with a signed form request', async () => {
  const originalFetch = globalThis.fetch;
  const originalBase = process.env.PAYU_BASE_URL;
  const originalEnv = process.env.PAYU_ENV;
  process.env.PAYU_BASE_URL = 'test.payu.in';
  process.env.PAYU_ENV = 'test';
  let requestUrl = '';
  let requestBody;
  globalThis.fetch = async (url, options) => {
    requestUrl = String(url);
    requestBody = new URLSearchParams(options.body);
    return new Response(JSON.stringify({
      status: 1,
      transaction_details: {
        SDORDER123: {
          txnid: 'SDORDER123',
          mihpayid: '123456789',
          amt: '299.00',
          status: 'success',
          unmappedstatus: 'captured',
        },
      },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const result = await verifyPayuTransaction('SDORDER123');
    assert.equal(requestUrl, 'https://test.payu.in/merchant/postservice.php?form=2');
    assert.equal(requestBody.get('key'), 'merchant-test-key');
    assert.equal(requestBody.get('command'), 'verify_payment');
    assert.equal(requestBody.get('var1'), 'SDORDER123');
    assert.equal(requestBody.get('hash'), buildPayuVerifyPaymentHash('SDORDER123'));
    assert.equal(result.found, true);
    assert.equal(result.details.unmappedstatus, 'captured');
  } finally {
    globalThis.fetch = originalFetch;
    if (originalBase === undefined) delete process.env.PAYU_BASE_URL; else process.env.PAYU_BASE_URL = originalBase;
    if (originalEnv === undefined) delete process.env.PAYU_ENV; else process.env.PAYU_ENV = originalEnv;
  }
});

test('PayU reconciliation keeps a transaction pending when PayU has not found it', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    status: 0,
    msg: '0 out of 1 Transactions Fetched Successfully',
    transaction_details: { SDORDER123: { mihpayid: 'Not Found', status: 'Not Found' } },
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  try {
    const result = await verifyPayuTransaction('SDORDER123');
    assert.equal(result.found, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('PayU response signatures are verified and malformed signatures fail safely', () => {
  const payload = {
    status: 'success',
    firstname: 'Customer',
    email: 'customer@example.com',
    productinfo: 'ServDeal booking',
    amount: '299.00',
    txnid: 'SDORDER123',
    key: 'merchant-test-key',
    udf1: '', udf2: '', udf3: '', udf4: '', udf5: '',
    udf6: '', udf7: '', udf8: '', udf9: '', udf10: '',
  };
  const reverse = [
    'merchant-test-salt', payload.status, payload.udf10, payload.udf9,
    payload.udf8, payload.udf7, payload.udf6, payload.udf5, payload.udf4,
    payload.udf3, payload.udf2, payload.udf1, payload.email, payload.firstname,
    payload.productinfo, payload.amount, payload.txnid, payload.key,
  ];
  const validHash = crypto.createHash('sha512').update(reverse.join('|')).digest('hex');
  assert.equal(verifyPayuResponseHash({ ...payload, hash: validHash }), true);
  assert.equal(verifyPayuResponseHash({ ...payload, hash: 'not-a-valid-hash' }), false);
});

test('CheckoutPro helper refuses missing merchant credentials', () => {
  delete process.env.PAYU_MERCHANT_SALT;
  assert.throws(() => generatePayuCheckoutProHash({ hashName: 'getBinInfo', hashString: 'merchant-test-key|command|value', payment }), /not configured/);
  process.env.PAYU_MERCHANT_SALT = 'merchant-test-salt';
});

test.after(() => {
  if (previousKey === undefined) delete process.env.PAYU_MERCHANT_KEY;
  else process.env.PAYU_MERCHANT_KEY = previousKey;
  if (previousSalt === undefined) delete process.env.PAYU_MERCHANT_SALT;
  else process.env.PAYU_MERCHANT_SALT = previousSalt;
});
