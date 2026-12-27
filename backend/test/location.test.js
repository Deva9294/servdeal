import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongod;
let app;
let token;
let user;

before(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'servdeal-test-access-secret';
  process.env.JWT_REFRESH_SECRET = 'servdeal-test-refresh-secret';
  process.env.CLIENT_URL = 'http://localhost:3000';

  // MongoDB 7 binaries use the OpenSSL 3 runtime available on current GitHub runners.
  mongod = await MongoMemoryServer.create({
    binary: { version: '7.0.14' },
    // MongoDB 7 removed ephemeralForTest; use the supported WiredTiger engine in CI.
    instance: { storageEngine: 'wiredTiger' },
  });
  process.env.MONGO_URI = mongod.getUri();
  await mongoose.connect(process.env.MONGO_URI);

  const [{ app: expressApp }, userModule, tokenModule] = await Promise.all([
    import('../src/appInstance.js'),
    import('../src/models/User.js'),
    import('../src/utils/generateToken.js'),
  ]);

  app = expressApp;
  const User = userModule.default;
  user = await User.create({
    name: 'ServDeal Test Customer',
    email: 'servdeal-location-test@example.com',
    phone: '9000000001',
    password: 'TestPassword123!',
  });
  token = tokenModule.signAccessToken({ id: user._id, role: user.role });
});

after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

test('GET /api/v1/health returns a healthy API response', async () => {
  const response = await request(app)
    .get('/api/v1/health')
    .expect(200);

  assert.equal(response.body.success, true);
  assert.equal(response.body.message, 'ServDeal API is running');
});

test('PATCH /api/v1/users/me rejects requests without authentication', async () => {
  const response = await request(app)
    .patch('/api/v1/users/me')
    .send({ location: { lat: 12.34, lng: 56.78 } })
    .expect(401);

  assert.equal(response.body.success, false);
});

test('PATCH /api/v1/users/me saves authenticated customer location', async () => {
  const response = await request(app)
    .patch('/api/v1/users/me')
    .set('Authorization', `Bearer ${token}`)
    .send({ location: { lat: 12.34, lng: 56.78 } })
    .expect(200);

  assert.equal(response.body.success, true);
  assert.deepEqual(response.body.data.location, { lat: 12.34, lng: 56.78 });

  const savedUser = await mongoose.model('User').findById(user._id);
  assert.equal(savedUser.location.lat, 12.34);
  assert.equal(savedUser.location.lng, 56.78);
});

test('customer accounts cannot access provider-only profile endpoints', async () => {
  const response = await request(app)
    .get('/api/v1/providers/profile/me')
    .set('Authorization', `Bearer ${token}`)
    .expect(403);

  assert.equal(response.body.success, false);
});

test('customer booking endpoints reject non-customer roles before controller execution', async () => {
  const providerUser = await mongoose.model('User').create({
    name: 'ServDeal Test Provider',
    email: 'servdeal-provider-route-test@example.com',
    phone: '9000000002',
    password: 'TestPassword123!',
    role: 'provider',
  });
  const providerToken = (await import('../src/utils/generateToken.js'))
    .signAccessToken({ id: providerUser._id, role: providerUser.role });

  const response = await request(app)
    .post('/api/v1/bookings')
    .set('Authorization', `Bearer ${providerToken}`)
    .send({})
    .expect(403);

  assert.equal(response.body.success, false);
});

test('customer cannot call provider-only booking OTP verification', async () => {
  const bookingId = new mongoose.Types.ObjectId().toString();
  const response = await request(app)
    .post(`/api/v1/enterprise/bookings/${bookingId}/otp/start/verify`)
    .set('Authorization', `Bearer ${token}`)
    .send({ otp: '123456' })
    .expect(403);

  assert.equal(response.body.success, false);
});

test('booking start OTP can only be consumed once under concurrent requests', async () => {
  const BookingOTP = (await import('../src/models/BookingOTP.js')).default;
  const { hashAccountOTP, verifyBookingStartOTP } = await import('../src/services/otpService.js');
  const bookingId = new mongoose.Types.ObjectId();
  await BookingOTP.create({
    booking: bookingId,
    startOTP: hashAccountOTP(bookingId, '123456'),
    startOTPExpires: new Date(Date.now() + 60_000),
    startOTPVerified: false,
  });

  const storedOtp = await BookingOTP.findOne({ booking: bookingId }).select('+startOTP');
  assert.notEqual(storedOtp.startOTP, '123456');
  const results = await Promise.all([
    verifyBookingStartOTP(bookingId, '123456'),
    verifyBookingStartOTP(bookingId, '123456'),
  ]);
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(results.filter((value) => !value).length, 1);
});

test('sending a first-time phone OTP does not create an unverified user', async () => {
  const phone = '9000000003';
  const response = await request(app)
    .post('/api/v1/auth/otp/send')
    .send({ phone })
    .expect(200);

  assert.equal(response.body.success, true);
  const existingUser = await mongoose.model('User').findOne({ phone });
  assert.equal(existingUser, null);

  const PendingPhoneOTP = (await import('../src/models/PendingPhoneOTP.js')).default;
  const pending = await PendingPhoneOTP.findOne({ phone });
  assert.ok(pending);
  assert.notEqual(pending.otpHash, '123456');
  assert.ok(pending.expiresAt > new Date());
});

test('first-time phone account is created only after correct OTP verification', async () => {
  const phone = '9000000004';
  const PendingPhoneOTP = (await import('../src/models/PendingPhoneOTP.js')).default;
  const { hashPendingPhoneOTP } = await import('../src/utils/phoneOtpSecurity.js');
  await PendingPhoneOTP.create({
    phone,
    otpHash: hashPendingPhoneOTP(phone, '654321'),
    expiresAt: new Date(Date.now() + 60_000),
    attempts: 0,
  });

  const response = await request(app)
    .post('/api/v1/auth/otp/verify')
    .send({ phone, otp: '654321' })
    .expect(200);

  assert.equal(response.body.success, true);
  assert.equal(response.body.user.role, 'customer');
  const createdUser = await mongoose.model('User').findOne({ phone });
  assert.ok(createdUser);
  assert.equal(createdUser.isVerified, true);
  assert.ok(await mongoose.model('Wallet').findOne({ user: createdUser._id }));

  await request(app)
    .post('/api/v1/auth/otp/verify')
    .send({ phone, otp: '654321' })
    .expect(400);
});

test('GET /auth/me never exposes OTP or refresh-token fields', async () => {
  await mongoose.model('User').findByIdAndUpdate(user._id, {
    otp: '123456',
    otpExpires: new Date(Date.now() + 60_000),
    refreshToken: 'sensitive-refresh-token',
  });

  const response = await request(app)
    .get('/api/v1/auth/me')
    .set('Authorization', `Bearer ${token}`)
    .expect(200);

  assert.equal(response.body.success, true);
  assert.equal(response.body.user.otp, undefined);
  assert.equal(response.body.user.otpExpires, undefined);
  assert.equal(response.body.user.refreshToken, undefined);
  assert.equal(response.body.user.password, undefined);
});

test('account OTPs are stored as keyed hashes and can be consumed only once', async () => {
  const { saveOTP, verifyOTP } = await import('../src/services/otpService.js');
  await saveOTP(user._id, '123456');

  const stored = await mongoose.model('User').findById(user._id).select('+otp +otpExpires');
  assert.notEqual(stored.otp, '123456');
  assert.equal(stored.otp.length, 64);

  const valid = await verifyOTP(stored, '123456');
  assert.equal(valid, true);
  const replay = await verifyOTP(stored, '123456');
  assert.equal(replay, false);
});

test('account OTP locks after five incorrect attempts and resend cannot bypass the lock', async () => {
  const User = mongoose.model('User');
  const { saveOTP, verifyOTP } = await import('../src/services/otpService.js');
  const lockedUser = await User.create({
    name: 'OTP Lockout Test',
    email: 'servdeal-otp-lockout-test@example.com',
    phone: '9000000099',
    password: 'TestPassword123!',
  });
  await saveOTP(lockedUser._id, '123456');
  const stored = await User.findById(lockedUser._id).select('+otp +otpExpires +otpAttempts +otpLockedUntil');
  for (let attempt = 0; attempt < 5; attempt += 1) {
    assert.equal(await verifyOTP(stored, '999999'), false);
  }
  const locked = await User.findById(lockedUser._id).select('+otp +otpExpires +otpAttempts +otpLockedUntil');
  assert.equal(locked.otp, undefined);
  assert.equal(locked.otpAttempts, 5);
  assert.ok(locked.otpLockedUntil > new Date());
  await assert.rejects(() => saveOTP(lockedUser._id, '123456'), (error) => error.statusCode === 429);
});
test('profile update response never exposes OTP or refresh-token fields', async () => {
  await mongoose.model('User').findByIdAndUpdate(user._id, {
    otp: 'legacy-otp',
    otpExpires: new Date(Date.now() + 60_000),
    refreshToken: 'sensitive-refresh-token',
  });

  const response = await request(app)
    .patch('/api/v1/users/me')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: 'Updated Customer' })
    .expect(200);

  assert.equal(response.body.data.otp, undefined);
  assert.equal(response.body.data.otpExpires, undefined);
  assert.equal(response.body.data.refreshToken, undefined);
  assert.equal(response.body.data.password, undefined);
});

test('admin user listing never exposes authentication secrets', async () => {
  const admin = await mongoose.model('User').create({
    name: 'ServDeal Test Admin',
    email: 'servdeal-admin-route-test@example.com',
    phone: '9000000005',
    password: 'TestPassword123!',
    role: 'admin',
  });
  await mongoose.model('User').findByIdAndUpdate(admin._id, {
    otp: 'legacy-otp',
    otpExpires: new Date(Date.now() + 60_000),
    refreshToken: 'sensitive-refresh-token',
  });
  const { signAccessToken } = await import('../src/utils/generateToken.js');
  const adminToken = signAccessToken({ id: admin._id, role: admin.role });

  const response = await request(app)
    .get('/api/v1/admin/users')
    .set('Authorization', `Bearer ${adminToken}`)
    .expect(200);

  const listedAdmin = response.body.data.find((item) => String(item._id) === String(admin._id));
  assert.ok(listedAdmin);
  assert.equal(listedAdmin.otp, undefined);
  assert.equal(listedAdmin.otpExpires, undefined);
  assert.equal(listedAdmin.refreshToken, undefined);
  assert.equal(listedAdmin.password, undefined);
});
